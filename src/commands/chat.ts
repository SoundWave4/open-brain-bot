import Anthropic from '@anthropic-ai/sdk';
import type { ChatMessage } from '../types';

const client = new Anthropic();

// In-memory conversation history per chat (keyed by remoteJid)
const histories = new Map<string, ChatMessage[]>();
const MAX_HISTORY = 20; // keep last 20 messages (10 exchanges)

function getHistory(chatId: string): ChatMessage[] {
  if (!histories.has(chatId)) {
    histories.set(chatId, []);
  }
  return histories.get(chatId)!;
}

function addToHistory(chatId: string, role: ChatMessage['role'], content: string): void {
  const history = getHistory(chatId);
  history.push({ role, content });
  // Trim to max
  while (history.length > MAX_HISTORY) {
    history.shift();
  }
}

// Called by /ask to inject results into chat context
function injectQueryContext(chatId: string, question: string, answer: string): void {
  addToHistory(chatId, 'user', `[/ask] ${question}`);
  addToHistory(chatId, 'assistant', answer);
}

// Called by /save to inject what was saved into chat context
function injectSaveContext(chatId: string, text: string, reply: string): void {
  addToHistory(chatId, 'user', `[/save] ${text}`);
  addToHistory(chatId, 'assistant', reply);
}

// Called by /search to inject web search results into chat context
function injectSearchContext(chatId: string, query: string, reply: string): void {
  addToHistory(chatId, 'user', `[/search] ${query}`);
  addToHistory(chatId, 'assistant', reply);
}

async function handleChat(text: string, chatId: string, imageBase64: string | null = null): Promise<string> {
  // Build the user message content
  let userContent: string | Anthropic.ContentBlockParam[];
  let historyText: string;
  if (imageBase64) {
    userContent = [
      { type: 'image', source: { type: 'base64', media_type: 'image/jpeg', data: imageBase64 } },
      { type: 'text', text: text || 'What do you see in this image?' },
    ];
    historyText = `[sent an image] ${text || ''}`;
  } else {
    userContent = text;
    historyText = text;
  }

  // Build messages: history + current message (don't add to history yet — wait for success)
  const history = getHistory(chatId);
  const messages: Anthropic.MessageParam[] = [...history, { role: 'user', content: userContent }];

  const response = await client.messages.create({
    model: 'claude-haiku-4-5-20251001',
    max_tokens: 1000,
    system: `You are "Open Brain" — a personal WhatsApp bot and second brain. You work in any chat (1-on-1 or group). Keep responses concise and conversational. You have memory of the recent conversation. If the user references a previous /ask, you have that context. You can see images when users send them with /chat.

About yourself (your architecture):
- You run on WhatsApp via Baileys (WhatsApp Web API) on a Node.js server hosted on Railway (24/7).
- Your brain is powered by Claude (Anthropic's AI) — specifically Claude Haiku 4.5 for fast, smart responses.
- Saved thoughts are stored in Supabase (PostgreSQL database with pgvector extension) for semantic vector search.
- When someone saves a thought, Claude extracts metadata (type, tags, priority) and OpenAI generates embeddings (text-embedding-ada-002) so queries can find relevant matches by meaning, not just keywords.
- Your conversation memory is per-chat and kept in-memory (not persisted across restarts). Use /compact to keep important context or /clear to start fresh.
- You were built as a second brain to capture and recall ideas, tasks, decisions, and more across any WhatsApp conversation.
- You can see and describe images when users send them with a /chat caption.

Available commands:
- /save <text> — Save an idea, task, decision, question, or reference to the group's shared brain. Claude extracts metadata (type, tags, priority) and it's stored with semantic embeddings for smart search.
- /ask <text> — Search the saved thoughts using natural language. Uses semantic similarity to find relevant matches and Claude summarizes the results.
- /chat <message> — Talk to you (Open Brain). You remember the last ${MAX_HISTORY} messages in this conversation.
- /search <text> — Search the internet in real-time using Brave Search. Great for news, facts, movies, prices, anything current.
- /edit <field> <value> — Edit the most recently saved thought. e.g. "/edit type task" or "/edit text updated idea".
- /stats — See brain analytics: total thoughts, top topics, types, most active savers.
- /todos — See all action items extracted from saved thoughts.
- /collect <prompt> — Read the last 15 messages from the chat and respond to a prompt about them. e.g. "/collect summarize this" or "/collect make a joke about what we said".
- /list [n] — Browse the last N saved thoughts (default 5, max 20).
- /context — Show the current conversation history (what you remember right now).
- /clear — Wipe the conversation history clean. Fresh start.
- /compact — Summarize the conversation into a short recap to free up space while keeping key info.
Also: React to any message with a brain emoji to save it. The bot also auto-captures interesting moments daily at 4 AM.

When users ask what you can do or need help, explain these commands naturally. You're helpful, casual, and to the point.`,
    messages,
  });

  const reply = (response.content[0] as Anthropic.TextBlock).text;
  // Only add to history after successful API call (prevents orphaned user messages)
  addToHistory(chatId, 'user', historyText);
  addToHistory(chatId, 'assistant', reply);

  return reply;
}

function handleContext(chatId: string): string {
  const history = getHistory(chatId);
  if (history.length === 0) {
    return 'No conversation history yet. Start chatting with /chat.';
  }

  const lines = history.map((msg, i) => {
    const prefix = msg.role === 'user' ? 'You' : 'Bot';
    const preview = msg.content.length > 100 ? msg.content.slice(0, 100) + '...' : msg.content;
    return `${i + 1}. [${prefix}] ${preview}`;
  });

  return `Conversation context (${history.length}/${MAX_HISTORY} messages):\n\n${lines.join('\n')}`;
}

function handleClear(chatId: string): string {
  const history = getHistory(chatId);
  const count = history.length;
  histories.delete(chatId);
  return count === 0
    ? 'Nothing to clear — history was already empty.'
    : `Cleared ${count} messages from conversation history.`;
}

async function handleCompact(chatId: string): Promise<string> {
  const history = getHistory(chatId);
  if (history.length < 4) {
    return 'Not enough history to compact.';
  }

  const response = await client.messages.create({
    model: 'claude-haiku-4-5-20251001',
    max_tokens: 500,
    system: 'Summarize the following conversation into a concise recap. Keep key facts, decisions, and context. Output only the summary, nothing else.',
    messages: [{ role: 'user', content: history.map(m => `${m.role}: ${m.content}`).join('\n') }],
  });

  const summary = (response.content[0] as Anthropic.TextBlock).text;
  const oldCount = history.length;

  // Replace history with just the summary
  histories.set(chatId, [
    { role: 'user', content: '[Previous conversation was compacted]' },
    { role: 'assistant', content: `Here\'s what we discussed:\n${summary}` },
  ]);

  return `Compacted ${oldCount} messages into a summary:\n\n${summary}`;
}

export { handleChat, injectQueryContext, injectSaveContext, injectSearchContext, getHistory, handleContext, handleClear, handleCompact };
