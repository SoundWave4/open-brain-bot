import makeWASocket, { useMultiFileAuthState, DisconnectReason, fetchLatestWaWebVersion, downloadMediaMessage, generateMessageIDV2 } from '@whiskeysockets/baileys';
import { useSupabaseAuthState } from './services/auth-store';
import { parseCommand } from './utils/parser';
import { handleSave } from './commands/save';
import { handleQuery } from './commands/query';
import { handleChat, injectQueryContext, injectSaveContext, injectSearchContext, handleContext, handleClear, handleCompact } from './commands/chat';
import { handleEdit } from './commands/edit';
import { handleCollect } from './commands/collect';
import { handleSearch } from './commands/search';
import { handleStats } from './commands/stats';
import { handleTodos } from './commands/todos';
import { handleList } from './commands/list';
import { cacheMessage, getMessage } from './services/message-cache';

// Phone numbers live in .env so they never end up in the repo.
// BOT_PHONE_NUMBER: the bot's own number (digits only, with country code)
// ALLOWED_NUMBERS: comma-separated phone numbers AND LIDs allowed to use commands
const PHONE_NUMBER = (process.env.BOT_PHONE_NUMBER || '').trim();
let pairingCodeRequested = false;

const ALLOWED_NUMBERS = new Set(
  (process.env.ALLOWED_NUMBERS || '')
    .split(',')
    .map((n) => n.trim())
    .filter(Boolean)
);

if (!PHONE_NUMBER) console.warn('[CONFIG] BOT_PHONE_NUMBER is not set in .env');
if (ALLOWED_NUMBERS.size === 0) console.warn('[CONFIG] ALLOWED_NUMBERS is empty in .env - nobody can use commands');

// IDs of messages the bot itself sent. The bot runs on the owner's number, so
// both the owner's messages and the bot's replies arrive with fromMe = true.
// Tracking the IDs lets us skip caching bot replies without dropping the
// owner's own messages (otherwise a brain-react could save a bot reply).
const botSentIds = new Set();
const MAX_BOT_SENT_IDS = 1000;

function rememberBotMessage(id: string): void {
  botSentIds.add(id);
  if (botSentIds.size > MAX_BOT_SENT_IDS) {
    botSentIds.delete(botSentIds.values().next().value!);
  }
}

// Rate limiting: 1 command per 5 seconds per user
const rateLimitMap = new Map<string, number>();
const RATE_LIMIT_MS = 5000;

function isRateLimited(sender: string): boolean {
  const now = Date.now();
  const last = rateLimitMap.get(sender);
  if (last && now - last < RATE_LIMIT_MS) return true;
  rateLimitMap.set(sender, now);
  return false;
}

function log(type: string, sender: string, text: string, durationMs?: number): void {
  const ts = new Date().toISOString();
  const preview = text.length > 80 ? text.slice(0, 80) + '...' : text;
  const duration = durationMs ? ` (${durationMs}ms)` : '';
  console.log(`[${ts}] [${type}] ${sender}: ${preview}${duration}`);
}

async function startWhatsApp(): Promise<void> {
  // Use Supabase for auth on Railway, local files for dev
  const useSupabase = process.env.RAILWAY_ENVIRONMENT || process.env.USE_SUPABASE_AUTH;
  const { state, saveCreds } = useSupabase
    ? await useSupabaseAuthState()
    : await useMultiFileAuthState('auth_info_baileys');

  const { version } = await fetchLatestWaWebVersion({});
  console.log('Using WA version:', version.join('.'));

  const sock = makeWASocket({
    printQRInTerminal: false,
    auth: state,
    version,
  });

  // Wrap sendMessage so every bot reply is recorded BEFORE it is sent.
  // Baileys emits our own message as a messages.upsert event on the next tick,
  // which can run before sendMessage resolves, so the ID is generated up front.
  const originalSendMessage = sock.sendMessage.bind(sock);
  sock.sendMessage = (jid, content, options = {}) => {
    const messageId = options.messageId || generateMessageIDV2(sock.user?.id);
    rememberBotMessage(messageId);
    return originalSendMessage(jid, content, { ...options, messageId });
  };

  sock.ev.on('creds.update', saveCreds);

  sock.ev.on('connection.update', async (update) => {
    const { connection, lastDisconnect } = update;

    if (connection === 'connecting' && !sock.authState.creds.registered && !pairingCodeRequested) {
      pairingCodeRequested = true;
      setTimeout(async () => {
        try {
          const code = await sock.requestPairingCode(PHONE_NUMBER);
          console.log('\n========================================');
          console.log('  PAIRING CODE:', code);
          console.log('  WhatsApp > Linked Devices > Link a Device');
          console.log('  > Link with phone number instead');
          console.log('========================================\n');
        } catch (err) {
          console.error('Failed to request pairing code:', (err as { message?: string }).message);
          pairingCodeRequested = false;
        }
      }, 5000);
    }

    if (connection === 'close') {
      const statusCode = (lastDisconnect?.error as { output?: { statusCode?: number } } | undefined)?.output?.statusCode;
      const shouldReconnect = statusCode !== DisconnectReason.loggedOut;
      console.log(`[${new Date().toISOString()}] Connection closed. Status: ${statusCode}. Reconnecting: ${shouldReconnect}`);
      if (shouldReconnect) {
        setTimeout(() => startWhatsApp(), 5000);
      }
    } else if (connection === 'open') {
      console.log(`[${new Date().toISOString()}] Connected to WhatsApp!`);
    }
  });

  sock.ev.on('messages.upsert', async ({ messages, type }) => {
    console.log(`[DEBUG] messages.upsert type=${type} count=${messages.length}`);
    for (const msg of messages) {
      console.log(`[DEBUG] msg fromMe=${msg.key.fromMe} remoteJid=${msg.key.remoteJid} hasMessage=${!!msg.message} messageType=${msg.message ? Object.keys(msg.message).join(',') : 'none'}`);
      if (!msg.message) continue;

      // Handle reaction messages (emoji-react to save)
      if (msg.message.reactionMessage) {
        const reaction = msg.message.reactionMessage;
        const emoji = reaction.text;
        if (emoji !== '🧠') continue;

        // Check if reactor is allowed
        const reactorNumber = (msg.key.participant || msg.key.remoteJid || '').replace(/[@:].*/g, '');
        if (!ALLOWED_NUMBERS.has(reactorNumber)) continue;

        // Look up the original message in cache
        const originalMsgId = reaction.key!.id!;
        const originalChatId = reaction.key!.remoteJid!;
        const cached = getMessage(originalChatId, originalMsgId);
        if (!cached) {
          await sock.sendMessage(msg.key.remoteJid!, { text: 'Could not find that message in my cache. I can only react-save messages sent in the last 24 hours.' });
          continue;
        }

        if (isRateLimited(reactorNumber)) {
          await sock.sendMessage(msg.key.remoteJid!, { text: 'Slow down! Wait a few seconds between commands.' });
          continue;
        }

        const start = Date.now();
        try {
          const reply = await handleSave(cached.text, cached.author, msg.key.remoteJid!);
          await sock.sendMessage(msg.key.remoteJid!, { text: reply });
          log('react-save', cached.author, cached.text, Date.now() - start);
        } catch (err) {
          console.error(`[${new Date().toISOString()}] React-save error:`, (err as { message?: string }).message);
          await sock.sendMessage(msg.key.remoteJid!, { text: 'Something went wrong saving that message.' });
        }
        continue;
      }

      const text = msg.message.conversation
        || msg.message.extendedTextMessage?.text
        || msg.message.imageMessage?.caption
        || '';
      const hasImage = !!msg.message.imageMessage;

      // Cache recent messages in memory only (for emoji-react lookups and /collect)
      const cacheAuthor = (msg.pushName || msg.key.participant || msg.key.remoteJid)!;
      const isBotReply = msg.key.fromMe && botSentIds.has(msg.key.id);
      if (text && !isBotReply) {
        cacheMessage(msg.key.remoteJid!, msg.key.id!, { text, author: cacheAuthor });
      }

      const parsed = parseCommand(text);
      if (!parsed) continue;

      const sender = (msg.pushName || msg.key.participant || msg.key.remoteJid)!;
      const groupId = msg.key.remoteJid!;

      // Check if sender is allowed
      let senderNumber: string;
      if (msg.key.fromMe) {
        senderNumber = PHONE_NUMBER;
      } else {
        senderNumber = (msg.key.participant || msg.key.remoteJid || '').replace(/[@:].*/g, '');
      }
      console.log(`[AUTH] senderNumber: ${senderNumber} | remoteJid: ${msg.key.remoteJid} | participant: ${msg.key.participant} | allowed: ${ALLOWED_NUMBERS.has(senderNumber)}`);
      if (!ALLOWED_NUMBERS.has(senderNumber)) {
        continue;
      }

      // Input validation
      if (parsed.error) {
        await sock.sendMessage(groupId, { text: parsed.error });
        continue;
      }

      // Rate limiting
      if (isRateLimited(sender)) {
        await sock.sendMessage(groupId, { text: 'Slow down! Wait a few seconds between commands.' });
        continue;
      }

      const start = Date.now();

      try {
        if (parsed.command === 'save') {
          const reply = await handleSave(parsed.text, sender, groupId);
          injectSaveContext(groupId, parsed.text, reply);
          await sock.sendMessage(groupId, { text: reply });
          log('save', sender, parsed.text, Date.now() - start);
        } else if (parsed.command === 'ask') {
          const reply = await handleQuery(parsed.text);
          injectQueryContext(groupId, parsed.text, reply);
          await sock.sendMessage(groupId, { text: reply });
          log('ask', sender, parsed.text, Date.now() - start);
        } else if (parsed.command === 'chat') {
          let imageBase64 = null;
          if (hasImage) {
            try {
              const buffer = await downloadMediaMessage(msg, 'buffer', {});
              imageBase64 = buffer.toString('base64');
            } catch (err) {
              console.error('Failed to download image:', (err as { message?: string }).message);
            }
          }
          const reply = await handleChat(parsed.text, groupId, imageBase64);
          await sock.sendMessage(groupId, { text: reply });
          log('chat', sender, parsed.text, Date.now() - start);
        } else if (parsed.command === 'search') {
          const reply = await handleSearch(parsed.text);
          injectSearchContext(groupId, parsed.text, reply);
          await sock.sendMessage(groupId, { text: reply });
          log('search', sender, parsed.text, Date.now() - start);
        } else if (parsed.command === 'edit') {
          const reply = await handleEdit(parsed.text, sender);
          await sock.sendMessage(groupId, { text: reply });
          log('edit', sender, parsed.text, Date.now() - start);
        } else if (parsed.command === 'context') {
          const reply = handleContext(groupId);
          await sock.sendMessage(groupId, { text: reply });
          log('context', sender, '', Date.now() - start);
        } else if (parsed.command === 'clear') {
          const reply = handleClear(groupId);
          await sock.sendMessage(groupId, { text: reply });
          log('clear', sender, '', Date.now() - start);
        } else if (parsed.command === 'compact') {
          const reply = await handleCompact(groupId);
          await sock.sendMessage(groupId, { text: reply });
          log('compact', sender, '', Date.now() - start);
        } else if (parsed.command === 'stats') {
          const reply = await handleStats();
          await sock.sendMessage(groupId, { text: reply });
          log('stats', sender, '', Date.now() - start);
        } else if (parsed.command === 'todos') {
          const reply = await handleTodos();
          await sock.sendMessage(groupId, { text: reply });
          log('todos', sender, '', Date.now() - start);
        } else if (parsed.command === 'list') {
          const reply = await handleList(parsed.text);
          await sock.sendMessage(groupId, { text: reply });
          log('list', sender, parsed.text || 'default', Date.now() - start);
        } else if (parsed.command === 'collect') {
          const reply = await handleCollect(parsed.text, groupId);
          await sock.sendMessage(groupId, { text: reply });
          log('collect', sender, parsed.text, Date.now() - start);
        }
      } catch (err) {
        console.error(`[${new Date().toISOString()}] Error:`, (err as { message?: string }).message);
        await sock.sendMessage(groupId, { text: 'Something went wrong. Try again.' });
      }
    }
  });
}

export { startWhatsApp };
