# Emoji-React Save, Daily Auto-Capture, MCP Server — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Add three features to Open Brain: save messages by reacting with a brain emoji, automatically capture interesting group chat moments daily at 4 AM Berlin time, and expose the brain as an MCP server for Claude Desktop / Claude Code.

**Architecture:** Features 1 and 2 share a message observation layer in whatsapp.js that caches non-command messages both in-memory (for instant reaction lookup) and in Supabase (for daily capture persistence). Feature 3 is a standalone Node.js script that reuses the existing service modules to expose four MCP tools over stdio.

**Tech Stack:** Node.js (CommonJS), Baileys v7, Supabase (PostgreSQL + pgvector), Claude Haiku 4.5, OpenAI embeddings, @modelcontextprotocol/server, zod

---

### Task 1: Message Cache Service

**Files:**
- Create: `src/services/message-cache.js`

- [ ] **Step 1: Create the message cache module**

```javascript
// src/services/message-cache.js
const MAX_MESSAGES_PER_CHAT = 200;
const MESSAGE_TTL_MS = 24 * 60 * 60 * 1000; // 24 hours

const cache = new Map(); // chatId -> Map(msgId -> { text, author, chatId, timestamp })

function cacheMessage(chatId, msgId, data) {
  if (!cache.has(chatId)) {
    cache.set(chatId, new Map());
  }
  const chatCache = cache.get(chatId);
  chatCache.set(msgId, { ...data, timestamp: Date.now() });

  // Evict oldest if over limit
  if (chatCache.size > MAX_MESSAGES_PER_CHAT) {
    const oldest = chatCache.keys().next().value;
    chatCache.delete(oldest);
  }
}

function getMessage(chatId, msgId) {
  const chatCache = cache.get(chatId);
  if (!chatCache) return null;
  const msg = chatCache.get(msgId);
  if (!msg) return null;
  if (Date.now() - msg.timestamp > MESSAGE_TTL_MS) {
    chatCache.delete(msgId);
    return null;
  }
  return msg;
}

// Hourly cleanup of expired messages
setInterval(() => {
  const now = Date.now();
  for (const [chatId, chatCache] of cache) {
    for (const [msgId, msg] of chatCache) {
      if (now - msg.timestamp > MESSAGE_TTL_MS) {
        chatCache.delete(msgId);
      }
    }
    if (chatCache.size === 0) cache.delete(chatId);
  }
}, 60 * 60 * 1000);

module.exports = { cacheMessage, getMessage };
```

- [ ] **Step 2: Verify module loads**

Run: `cd open-brain && node -e "const mc = require('./src/services/message-cache'); mc.cacheMessage('chat1', 'msg1', { text: 'hello', author: 'test' }); console.log(mc.getMessage('chat1', 'msg1')); console.log('missing:', mc.getMessage('chat1', 'nope')); process.exit(0);"`

Expected: prints `{ text: 'hello', author: 'test', chatId: undefined, timestamp: <number> }` then `missing: null`

- [ ] **Step 3: Commit**

```bash
git add src/services/message-cache.js
git commit -m "feat: add in-memory message cache for emoji-react lookups"
```

---

### Task 2: Emoji-React Save in whatsapp.js

**Files:**
- Modify: `src/whatsapp.js`

This task adds two behaviors to the `messages.upsert` handler:
1. Cache every non-command message from allowed users
2. Detect brain emoji reactions and trigger the save flow

- [ ] **Step 1: Add imports at the top of whatsapp.js**

After the existing imports, add:

```javascript
const { cacheMessage, getMessage } = require('./services/message-cache');
```

- [ ] **Step 2: Cache non-command messages**

In the `messages.upsert` handler, right after the existing `if (!msg.message) continue;` line and text extraction, but BEFORE the `const parsed = parseCommand(text)` line — add message caching. The key change is: we cache the message first, THEN check if it's a command.

Replace this section in whatsapp.js:

```javascript
      const text = msg.message.conversation
        || msg.message.extendedTextMessage?.text
        || msg.message.imageMessage?.caption
        || '';
      const hasImage = !!msg.message.imageMessage;
      const parsed = parseCommand(text);
      if (!parsed) continue;
```

With:

```javascript
      // Handle reaction messages (emoji-react to save)
      if (msg.message.reactionMessage) {
        const reaction = msg.message.reactionMessage;
        const emoji = reaction.text;
        if (emoji !== '🧠') continue;

        // Check if reactor is allowed
        const reactorNumber = (msg.key.participant || msg.key.remoteJid || '').replace(/[@:].*/g, '');
        if (!ALLOWED_NUMBERS.has(reactorNumber)) continue;

        // Look up the original message in cache
        const originalMsgId = reaction.key.id;
        const originalChatId = reaction.key.remoteJid;
        const cached = getMessage(originalChatId, originalMsgId);
        if (!cached) {
          await sock.sendMessage(msg.key.remoteJid, { text: 'Could not find that message in my cache. I can only react-save messages sent in the last 24 hours.' });
          continue;
        }

        if (isRateLimited(reactorNumber)) {
          await sock.sendMessage(msg.key.remoteJid, { text: 'Slow down! Wait a few seconds between commands.' });
          continue;
        }

        const start = Date.now();
        try {
          const reply = await handleSave(cached.text, cached.author, msg.key.remoteJid);
          await sock.sendMessage(msg.key.remoteJid, { text: reply });
          log('react-save', cached.author, cached.text, Date.now() - start);
        } catch (err) {
          console.error(`[${new Date().toISOString()}] React-save error:`, err.message);
          await sock.sendMessage(msg.key.remoteJid, { text: 'Something went wrong saving that message.' });
        }
        continue;
      }

      const text = msg.message.conversation
        || msg.message.extendedTextMessage?.text
        || msg.message.imageMessage?.caption
        || '';
      const hasImage = !!msg.message.imageMessage;

      // Cache all messages from allowed users (for emoji-react lookups)
      const cacheAuthor = msg.pushName || msg.key.participant || msg.key.remoteJid;
      const cacheSenderNumber = msg.key.fromMe
        ? PHONE_NUMBER
        : (msg.key.participant || msg.key.remoteJid || '').replace(/[@:].*/g, '');
      if (text && ALLOWED_NUMBERS.has(cacheSenderNumber)) {
        cacheMessage(msg.key.remoteJid, msg.key.id, { text, author: cacheAuthor });
      }

      const parsed = parseCommand(text);
      if (!parsed) continue;
```

- [ ] **Step 3: Verify syntax**

Run: `cd open-brain && node -c src/whatsapp.js && echo "OK"`

Expected: `OK`

- [ ] **Step 4: Commit**

```bash
git add src/whatsapp.js
git commit -m "feat: emoji-react to save — react with brain emoji to save any message"
```

---

### Task 3: Supabase daily_messages Table + Helpers

**Files:**
- Modify: `src/services/supabase.js`

- [ ] **Step 1: Create the daily_messages table in Supabase**

Run this SQL in the Supabase SQL Editor (Dashboard > SQL Editor) for your project:

```sql
CREATE TABLE daily_messages (
  id uuid DEFAULT gen_random_uuid() PRIMARY KEY,
  text text NOT NULL,
  author text NOT NULL,
  chat_id text NOT NULL,
  created_at timestamptz DEFAULT now()
);
```

- [ ] **Step 2: Add helper functions to supabase.js**

Add these functions before the `module.exports` line in `src/services/supabase.js`:

```javascript
async function storeDailyMessage(message) {
  const { error } = await supabase
    .from('daily_messages')
    .insert(message);
  if (error) throw error;
}

async function getActiveDailyChats() {
  const { data, error } = await supabase
    .from('daily_messages')
    .select('chat_id');
  if (error) throw error;
  return [...new Set((data || []).map(d => d.chat_id))];
}

async function getDailyMessages(chatId) {
  const { data, error } = await supabase
    .from('daily_messages')
    .select('text, author, created_at')
    .eq('chat_id', chatId)
    .order('created_at', { ascending: true });
  if (error) throw error;
  return data || [];
}

async function clearDailyMessages(chatId) {
  const { error } = await supabase
    .from('daily_messages')
    .delete()
    .eq('chat_id', chatId);
  if (error) throw error;
}
```

- [ ] **Step 3: Update the module.exports**

Replace the existing exports line:

```javascript
module.exports = { supabase, saveThought, searchThoughts };
```

With:

```javascript
module.exports = { supabase, saveThought, searchThoughts, storeDailyMessage, getActiveDailyChats, getDailyMessages, clearDailyMessages };
```

- [ ] **Step 4: Verify syntax**

Run: `cd open-brain && node -c src/services/supabase.js && echo "OK"`

Expected: `OK`

- [ ] **Step 5: Commit**

```bash
git add src/services/supabase.js
git commit -m "feat: add daily_messages Supabase helpers for daily auto-capture"
```

---

### Task 4: Daily Capture Service

**Files:**
- Create: `src/services/daily-capture.js`

- [ ] **Step 1: Create the daily capture module**

```javascript
// src/services/daily-capture.js
const Anthropic = require('@anthropic-ai/sdk');
const { getActiveDailyChats, getDailyMessages, clearDailyMessages, saveThought } = require('./supabase');
const { extractMetadata } = require('./claude');
const { generateEmbedding } = require('./embeddings');

const client = new Anthropic();

async function extractDailyThoughts(messages) {
  const transcript = messages
    .map(m => `[${m.author}]: ${m.text}`)
    .join('\n');

  const response = await client.messages.create({
    model: 'claude-haiku-4-5-20251001',
    max_tokens: 1500,
    messages: [{
      role: 'user',
      content: `Here's a day's WhatsApp conversation. Pick the 3-5 most interesting, important, or valuable things said — ideas, decisions, insights, plans, or anything worth remembering.

Return ONLY a JSON array of strings, each a standalone thought worth saving. Make each thought self-contained (someone reading it later should understand it without the conversation). If nothing is worth saving, return [].

Conversation:
${transcript}`,
    }],
  });

  let json = response.content[0].text;
  json = json.replace(/^```(?:json)?\s*\n?/i, '').replace(/\n?```\s*$/i, '');
  return JSON.parse(json);
}

async function runDailyCapture(sendMessage) {
  console.log(`[${new Date().toISOString()}] Running daily auto-capture...`);

  const chatIds = await getActiveDailyChats();

  for (const chatId of chatIds) {
    const messages = await getDailyMessages(chatId);

    if (messages.length < 5) {
      await clearDailyMessages(chatId);
      continue;
    }

    try {
      const thoughts = await extractDailyThoughts(messages);

      if (!thoughts || thoughts.length === 0) {
        await clearDailyMessages(chatId);
        continue;
      }

      const savedPreviews = [];
      for (const thought of thoughts) {
        const [metadata, embedding] = await Promise.all([
          extractMetadata(thought),
          generateEmbedding(thought),
        ]);

        await saveThought({
          content: thought,
          embedding,
          author: 'daily-capture',
          topics: metadata.topics || [],
          type: metadata.type || 'idea',
          action_items: metadata.action_items || [],
          people: metadata.people || [],
          group_id: chatId,
        });

        const preview = thought.length > 60 ? thought.slice(0, 60) + '...' : thought;
        savedPreviews.push(preview);
      }

      const summary = `*Daily Capture* -- Saved ${savedPreviews.length} thoughts from today:\n\n${savedPreviews.map((p, i) => `${i + 1}. ${p}`).join('\n')}`;
      await sendMessage(chatId, summary);
    } catch (err) {
      console.error(`[daily-capture] Error processing chat ${chatId}:`, err.message);
    }

    await clearDailyMessages(chatId);
  }

  console.log(`[${new Date().toISOString()}] Daily auto-capture complete.`);
}

let sendFn = null;

function setSendFunction(fn) {
  sendFn = fn;
}

function startDailyCaptureScheduler() {
  console.log('[daily-capture] Scheduler started (4:00 AM Europe/Berlin)');

  let lastRunDate = null;

  setInterval(() => {
    const berlinTime = new Date().toLocaleString('en-US', { timeZone: 'Europe/Berlin' });
    const now = new Date(berlinTime);
    const hours = now.getHours();
    const minutes = now.getMinutes();
    const dateStr = now.toDateString();

    if (hours === 4 && minutes === 0 && lastRunDate !== dateStr) {
      lastRunDate = dateStr;
      if (!sendFn) {
        console.log('[daily-capture] No send function set, skipping');
        return;
      }
      runDailyCapture(sendFn).catch(err => {
        console.error('[daily-capture] Failed:', err.message);
      });
    }
  }, 60000); // check every minute
}

module.exports = { startDailyCaptureScheduler, setSendFunction, runDailyCapture };
```

- [ ] **Step 2: Verify syntax**

Run: `cd open-brain && node -c src/services/daily-capture.js && echo "OK"`

Expected: `OK`

- [ ] **Step 3: Commit**

```bash
git add src/services/daily-capture.js
git commit -m "feat: add daily auto-capture service — extracts interesting thoughts at 4 AM Berlin time"
```

---

### Task 5: Wire Daily Capture + Message Storage into whatsapp.js

**Files:**
- Modify: `src/whatsapp.js`

- [ ] **Step 1: Add daily capture imports**

At the top of whatsapp.js, after the existing imports, add:

```javascript
const { startDailyCaptureScheduler, setSendFunction } = require('./services/daily-capture');
const { storeDailyMessage } = require('./services/supabase');
```

- [ ] **Step 2: Store non-command messages to daily_messages**

In the `messages.upsert` handler, right after the message caching block (added in Task 2) and right before the `const parsed = parseCommand(text);` line, add:

```javascript
      // Store non-command messages for daily auto-capture
      if (text && ALLOWED_NUMBERS.has(cacheSenderNumber) && !text.startsWith('/')) {
        storeDailyMessage({ text, author: cacheAuthor, chat_id: msg.key.remoteJid })
          .catch(err => console.error('[daily-store] Error:', err.message));
      }
```

- [ ] **Step 3: Start scheduler and update send function on connect**

Add a module-level variable at the top of the file (after the `ALLOWED_NUMBERS` set):

```javascript
let schedulerStarted = false;
```

In the `connection.update` handler, inside the `connection === 'open'` block, add after the existing console.log:

```javascript
      setSendFunction(async (chatId, text) => {
        await sock.sendMessage(chatId, { text });
      });
      if (!schedulerStarted) {
        schedulerStarted = true;
        startDailyCaptureScheduler();
      }
```

- [ ] **Step 4: Verify syntax**

Run: `cd open-brain && node -c src/whatsapp.js && echo "OK"`

Expected: `OK`

- [ ] **Step 5: Commit**

```bash
git add src/whatsapp.js
git commit -m "feat: wire daily auto-capture — store messages + start 4 AM scheduler"
```

---

### Task 6: MCP Server

**Files:**
- Create: `src/mcp-server.js`
- Modify: `package.json` (via npm install)

- [ ] **Step 1: Install MCP SDK and zod**

Run: `cd open-brain && npm install @modelcontextprotocol/server zod`

If `@modelcontextprotocol/server` is not found, try: `npm install @modelcontextprotocol/sdk zod`

Note which package installed. If it was `@modelcontextprotocol/sdk`, adjust the import in step 2:
- Use `@modelcontextprotocol/sdk/server/mcp.js` instead of `@modelcontextprotocol/server`
- Use `@modelcontextprotocol/sdk/server/stdio.js` for StdioServerTransport

- [ ] **Step 2: Create the MCP server**

```javascript
// src/mcp-server.js
require('dotenv').config();

async function main() {
  // Dynamic import for ESM-only MCP SDK
  const { McpServer } = await import('@modelcontextprotocol/server');
  const { StdioServerTransport } = await import('@modelcontextprotocol/server');
  const { z } = await import('zod');

  // Local CJS modules
  const { supabase, saveThought, searchThoughts } = require('./services/supabase');
  const { generateEmbedding } = require('./services/embeddings');
  const { extractMetadata } = require('./services/claude');

  const server = new McpServer({
    name: 'open-brain',
    version: '1.0.0',
  });

  // Tool 1: Search thoughts semantically
  server.registerTool(
    'search_thoughts',
    {
      title: 'Search Thoughts',
      description: 'Search the Open Brain database semantically. Finds saved thoughts by meaning, not just keywords.',
      inputSchema: z.object({
        query: z.string().describe('The search query — what are you looking for?'),
      }),
    },
    async ({ query }) => {
      const embedding = await generateEmbedding(query);
      const results = await searchThoughts(embedding, 10);
      if (!results || results.length === 0) {
        return { content: [{ type: 'text', text: 'No matching thoughts found.' }] };
      }
      const formatted = results.map((t, i) => {
        const date = new Date(t.created_at).toLocaleDateString('en-GB');
        return `${i + 1}. [${t.type}] ${t.content}\n   Author: ${t.author} | Date: ${date} | Topics: ${(t.topics || []).join(', ') || 'none'}`;
      }).join('\n\n');
      return { content: [{ type: 'text', text: `Found ${results.length} thoughts:\n\n${formatted}` }] };
    }
  );

  // Tool 2: Capture a new thought
  server.registerTool(
    'capture_thought',
    {
      title: 'Capture Thought',
      description: 'Save a new thought to the Open Brain database. Claude extracts metadata and OpenAI generates embeddings for semantic search.',
      inputSchema: z.object({
        text: z.string().describe('The thought to save'),
        author: z.string().optional().describe('Who is saving this thought (default: mcp-user)'),
      }),
    },
    async ({ text, author }) => {
      const [metadata, embedding] = await Promise.all([
        extractMetadata(text),
        generateEmbedding(text),
      ]);

      await saveThought({
        content: text,
        embedding,
        author: author || 'mcp-user',
        topics: metadata.topics || [],
        type: metadata.type || 'idea',
        action_items: metadata.action_items || [],
        people: metadata.people || [],
        group_id: 'mcp',
      });

      return {
        content: [{ type: 'text', text: `Saved! Type: ${metadata.type || 'idea'} | Topics: ${(metadata.topics || []).join(', ') || 'none'}` }],
      };
    }
  );

  // Tool 3: List recent thoughts
  server.registerTool(
    'list_thoughts',
    {
      title: 'List Thoughts',
      description: 'Browse the most recent thoughts saved in Open Brain.',
      inputSchema: z.object({
        count: z.number().optional().describe('Number of thoughts to return (default 5, max 20)'),
      }),
    },
    async ({ count }) => {
      const limit = Math.min(Math.max(count || 5, 1), 20);
      const { data, error } = await supabase
        .from('thoughts')
        .select('content, type, author, topics, created_at')
        .order('created_at', { ascending: false })
        .limit(limit);

      if (error) throw error;
      if (!data || !data.length) {
        return { content: [{ type: 'text', text: 'No saved thoughts yet.' }] };
      }

      const formatted = data.map((t, i) => {
        const date = new Date(t.created_at).toLocaleDateString('en-GB');
        return `${i + 1}. [${t.type}] ${t.content}\n   Topics: ${(t.topics || []).join(', ') || 'none'} | ${t.author} | ${date}`;
      }).join('\n\n');

      return { content: [{ type: 'text', text: `Recent thoughts (${data.length}):\n\n${formatted}` }] };
    }
  );

  // Tool 4: Brain stats
  server.registerTool(
    'thought_stats',
    {
      title: 'Thought Stats',
      description: 'Get analytics about the Open Brain: total thoughts, top topics, types, most active savers.',
      inputSchema: z.object({}),
    },
    async () => {
      const { count: total } = await supabase
        .from('thoughts')
        .select('*', { count: 'exact', head: true });

      const weekAgo = new Date(Date.now() - 7 * 24 * 60 * 60 * 1000).toISOString();
      const { count: thisWeek } = await supabase
        .from('thoughts')
        .select('*', { count: 'exact', head: true })
        .gte('created_at', weekAgo);

      const { data: thoughts } = await supabase
        .from('thoughts')
        .select('topics, type, author');

      const topicCounts = {};
      const typeCounts = {};
      const authorCounts = {};
      for (const t of thoughts || []) {
        if (t.topics) {
          for (const topic of t.topics) {
            topicCounts[topic] = (topicCounts[topic] || 0) + 1;
          }
        }
        if (t.type) typeCounts[t.type] = (typeCounts[t.type] || 0) + 1;
        if (t.author) authorCounts[t.author] = (authorCounts[t.author] || 0) + 1;
      }

      const topTopics = Object.entries(topicCounts).sort((a, b) => b[1] - a[1]).slice(0, 5);
      const types = Object.entries(typeCounts).sort((a, b) => b[1] - a[1]);
      const savers = Object.entries(authorCounts).sort((a, b) => b[1] - a[1]).slice(0, 5);

      const stats = `Open Brain Stats\n\nTotal: ${total || 0}\nThis week: ${thisWeek || 0}\n\nTop topics: ${topTopics.map(([t, c]) => `${t} (${c})`).join(', ') || 'none'}\nBy type: ${types.map(([t, c]) => `${t}: ${c}`).join(', ') || 'none'}\nMost active: ${savers.map(([a, c]) => `${a}: ${c}`).join(', ') || 'none'}`;
      return { content: [{ type: 'text', text: stats }] };
    }
  );

  const transport = new StdioServerTransport();
  await server.connect(transport);
  console.error('[open-brain-mcp] Server running on stdio');
}

main().catch(err => {
  console.error('[open-brain-mcp] Fatal:', err.message);
  process.exit(1);
});
```

**Important:** If the installed package was `@modelcontextprotocol/sdk` instead of `@modelcontextprotocol/server`, replace:
```javascript
const { McpServer } = await import('@modelcontextprotocol/server');
const { StdioServerTransport } = await import('@modelcontextprotocol/server');
```
With:
```javascript
const { McpServer } = await import('@modelcontextprotocol/sdk/server/mcp.js');
const { StdioServerTransport } = await import('@modelcontextprotocol/sdk/server/stdio.js');
```

Also check if zod needs `/v4` subpath: `const z = await import('zod/v4');` vs `const z = await import('zod');`. Use whichever resolves without error.

- [ ] **Step 3: Verify syntax**

Run: `cd open-brain && node -c src/mcp-server.js && echo "OK"`

Expected: `OK`

- [ ] **Step 4: Test with MCP Inspector (optional, requires .env)**

Run: `cd open-brain && npx @modelcontextprotocol/inspector node src/mcp-server.js`

This opens a browser UI where you can test each tool interactively.

- [ ] **Step 5: Commit**

```bash
git add src/mcp-server.js package.json package-lock.json
git commit -m "feat: add MCP server — exposes Open Brain to Claude Desktop and Claude Code"
```

---

### Task 7: Configure MCP + Update Docs

**Files:**
- Modify: `%APPDATA%\Claude\claude_desktop_config.json` (Claude Desktop config)
- Modify: `src/commands/chat.js` (system prompt)
- Modify: `CLAUDE.md`

- [ ] **Step 1: Configure Claude Desktop**

Read the existing `%APPDATA%\Claude\claude_desktop_config.json`. If it doesn't exist, create it. Add the `open-brain` MCP server entry under `mcpServers`:

```json
{
  "mcpServers": {
    "open-brain": {
      "command": "node",
      "args": ["/path/to/open-brain/src/mcp-server.js"],
      "env": {
        "SUPABASE_URL": "<copy from .env>",
        "SUPABASE_SERVICE_KEY": "<copy from .env>",
        "OPENAI_API_KEY": "<copy from .env>",
        "ANTHROPIC_API_KEY": "<copy from .env>"
      }
    }
  }
}
```

If there are already other MCP servers configured, merge `open-brain` into the existing `mcpServers` object.

- [ ] **Step 2: Configure Claude Code**

Add to `~/.claude/settings.json` under `mcpServers` (same format as Claude Desktop):

```json
{
  "mcpServers": {
    "open-brain": {
      "command": "node",
      "args": ["/path/to/open-brain/src/mcp-server.js"],
      "env": {
        "SUPABASE_URL": "<copy from .env>",
        "SUPABASE_SERVICE_KEY": "<copy from .env>",
        "OPENAI_API_KEY": "<copy from .env>",
        "ANTHROPIC_API_KEY": "<copy from .env>"
      }
    }
  }
}
```

- [ ] **Step 3: Update system prompt in chat.js**

In `src/commands/chat.js`, add these lines to the system prompt string (inside the `Available commands:` section), after the `/edit` line:

```
- /stats — See brain analytics: total thoughts, top topics, types, most active savers.
- /todos — See all action items extracted from saved thoughts.
- /list [n] — Browse the last N saved thoughts (default 5, max 20).
Also: React to any message with a 🧠 emoji to save it. The bot also auto-captures interesting moments daily at 4 AM.
```

- [ ] **Step 4: Update CLAUDE.md**

Add to the Commands table and Project Structure as needed. Also add a new section:

```markdown
## Emoji-React Save
React to any message with 🧠 to save it. Bot caches the last 200 messages per chat (24h TTL) for lookups. Only the brain emoji triggers a save.

## Daily Auto-Capture
At 4:00 AM Berlin time, the bot analyzes all non-command messages from the day. If a chat had 5+ messages, Claude picks the 3-5 most interesting things and auto-saves them. Messages are stored in the `daily_messages` Supabase table for persistence across restarts.

## MCP Server
`src/mcp-server.js` is a standalone MCP server that exposes the brain to Claude Desktop and Claude Code. It runs as a separate process (not part of the WhatsApp bot). Tools: `search_thoughts`, `capture_thought`, `list_thoughts`, `thought_stats`. Configure in Claude Desktop config and Claude Code settings.
```

- [ ] **Step 5: Commit**

```bash
git add src/commands/chat.js CLAUDE.md
git commit -m "docs: update system prompt and CLAUDE.md with new features"
```
