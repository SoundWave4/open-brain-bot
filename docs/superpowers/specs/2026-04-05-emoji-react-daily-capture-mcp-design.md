# Open Brain — Emoji-React Save, Daily Auto-Capture, MCP Server

**Date:** 2026-04-05
**Status:** Approved

## Overview

Three new features for Open Brain:
1. React with a brain emoji to save any message
2. Automatic daily capture of interesting group chat moments
3. MCP server so Claude Desktop / Claude Code can access the brain

---

## Feature 1: Emoji-React to Save

### Behavior

- Bot silently caches every non-command message from allowed users in an in-memory Map
- Cache key: message ID. Value: `{ text, author, chatId, timestamp }`
- Max 200 messages per chat, auto-evicted after 24 hours
- When a user reacts to any message with the brain emoji, the bot:
  1. Checks the reactor is in `ALLOWED_NUMBERS`
  2. Looks up the reacted-to message in the cache
  3. Runs the standard save flow (Claude metadata extraction + OpenAI embedding + Supabase insert)
  4. Replies with the same confirmation format as `/save`
- Only the brain emoji triggers a save. All other reactions are ignored.
- Zero token consumption from caching. Tokens only used on the actual save.

### Files

- **New:** `src/services/message-cache.js` — in-memory message cache with TTL eviction
- **Modified:** `src/whatsapp.js` — cache incoming messages + handle reaction messages

---

## Feature 2: Daily Auto-Capture

### Behavior

- Every non-command message from allowed users is stored in a Supabase `daily_messages` table (text, author, chat_id, timestamp). No embeddings, no AI calls.
- At 4:00 AM Berlin time (`Europe/Berlin`), a scheduler triggers per active chat:
  1. Fetches all `daily_messages` for that chat
  2. Skips chats with fewer than 5 messages
  3. Sends messages to Claude Haiku with prompt: "Pick the 3-5 most interesting/important things said today. Return each as a standalone thought."
  4. Runs the standard save flow for each extracted thought
  5. Sends a summary to the group listing what was captured
  6. Deletes processed messages from `daily_messages`

### Supabase Migration

```sql
CREATE TABLE daily_messages (
  id uuid DEFAULT gen_random_uuid() PRIMARY KEY,
  text text NOT NULL,
  author text NOT NULL,
  chat_id text NOT NULL,
  created_at timestamptz DEFAULT now()
);
```

### Token Cost

- One Claude Haiku call per active chat per day (analyzing messages)
- One metadata extraction + one embedding per saved thought (3-5 per chat)
- Estimated: $0.01-0.02/day

### Files

- **New:** `src/services/daily-capture.js` — scheduler + capture logic
- **Modified:** `src/whatsapp.js` — store non-command messages to `daily_messages`
- **Modified:** `src/services/supabase.js` — `storeDailyMessage()`, `getDailyMessages()`, `clearDailyMessages()` helpers

---

## Feature 3: MCP Server (Local stdio)

### Behavior

A standalone Node.js script implementing MCP protocol over stdio. Runs as a separate process launched by Claude Desktop / Claude Code. Shares the same Supabase database as the WhatsApp bot.

### MCP Tools

| Tool | Input | Output |
|------|-------|--------|
| `search_thoughts` | `query` (string) | Array of matching thoughts (semantic search via embeddings) |
| `capture_thought` | `text` (string), `author` (string, default "mcp-user") | Save confirmation with extracted metadata |
| `list_thoughts` | `count` (number, default 5, max 20) | Array of recent thoughts |
| `thought_stats` | none | Totals, top topics, type breakdown, active savers |

### Configuration

**Claude Desktop** (`%APPDATA%\Claude\claude_desktop_config.json`):
```json
{
  "mcpServers": {
    "open-brain": {
      "command": "node",
      "args": ["/path/to/open-brain/src/mcp-server.js"],
      "env": {
        "SUPABASE_URL": "...",
        "SUPABASE_SERVICE_KEY": "...",
        "OPENAI_API_KEY": "...",
        "ANTHROPIC_API_KEY": "..."
      }
    }
  }
}
```

**Claude Code** (`~/.claude/settings.json`):
Same format under `mcpServers`.

### Dependencies

- `@modelcontextprotocol/sdk` (new npm dependency)

### Files

- **New:** `src/mcp-server.js` — standalone MCP server
- **Modified:** `package.json` — add `@modelcontextprotocol/sdk` dependency
- No changes to existing bot code. Separate process, shared database.

---

## Shared Infrastructure

### Message Flow (Emoji-React + Daily Capture)

Both features need the bot to observe non-command messages. The flow in `whatsapp.js`:

```
Message arrives
  -> Is it a command? -> handle command (existing flow)
  -> Is it a reaction? -> check for brain emoji -> save (Feature 1)
  -> Is it a regular message from allowed user?
       -> Cache in message-cache.js (Feature 1)
       -> Store in daily_messages table (Feature 2)
```

### What Doesn't Change

- All existing commands work exactly as before
- Model stays `claude-haiku-4-5-20251001` everywhere
- Auth/rate-limiting unchanged
- Supabase `thoughts` table schema unchanged
