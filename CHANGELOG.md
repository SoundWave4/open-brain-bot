# Changelog

## 2026-11-28 — Migrated to TypeScript

- All source files are now TypeScript in strict mode; `npm start` compiles to `dist/` and runs it
- Shared types in `src/types.ts`: `Thought`, `NewThought`, `ChatMessage`, `ParsedCommand`, `ThoughtMetadata` and more
- `scripts/import-guide.js` moved to `src/import-guide.ts` so it builds with the rest
- No behavior changes: same commands, Supabase schema and prompts

## 2026-11-27 — Phone numbers moved to .env

- The bot's own number and the allowed-users list now come from `BOT_PHONE_NUMBER` and `ALLOWED_NUMBERS` in `.env` instead of `src/whatsapp.js`
- Added `.env.example` listing every variable the bot needs

### Fix: brain-react could save the bot's own replies
- The bot runs on the owner's number, so its replies arrive with `fromMe = true` like the owner's messages and were cached for react-save and `/collect`
- `sock.sendMessage` is now wrapped to record each reply's ID before sending; those IDs are skipped when caching, while the owner's own messages are still cached

## 2026-04-05 — Emoji-React Save, Daily Auto-Capture, MCP Server

### New Commands
- `/stats` — Brain analytics: total thoughts, top topics, type breakdown, most active savers
- `/todos` — Show all action items extracted from saved thoughts (up to 15)
- `/list [n]` — Browse the last N saved thoughts (default 5, max 20)

### Emoji-React to Save
- React to any message with the brain emoji to save it to the database
- Bot silently caches recent messages in memory (200 per chat, 24h TTL)
- No token cost until someone actually reacts — then runs the normal save flow

### Daily Auto-Capture
- All non-command messages from allowed users are stored in a `daily_messages` Supabase table
- At 4:00 AM Berlin time, Claude analyzes the day's conversation per chat
- Picks the 3-5 most interesting things and auto-saves them as thoughts
- Sends a summary to the group with what was captured
- Skips chats with fewer than 5 messages
- Requires `daily_messages` table in Supabase (see SQL migration below)

### MCP Server
- New standalone MCP server at `src/mcp-server.js`
- Exposes the brain to Claude Desktop and Claude Code via stdio
- Four tools: `search_thoughts`, `capture_thought`, `list_thoughts`, `thought_stats`
- Configured in Claude Desktop config and `.mcp.json` for Claude Code
- Same database, same embeddings, same AI — just a different door into the brain

### Migration Required
```sql
CREATE TABLE daily_messages (
  id uuid DEFAULT gen_random_uuid() PRIMARY KEY,
  text text NOT NULL,
  author text NOT NULL,
  chat_id text NOT NULL,
  created_at timestamptz DEFAULT now()
);
```

### Files Added
- `src/services/message-cache.js` — in-memory message cache for emoji-react
- `src/services/daily-capture.js` — daily auto-capture scheduler and logic
- `src/mcp-server.js` — standalone MCP server
- `src/commands/stats.js`, `src/commands/todos.js`, `src/commands/list.js`
- `.mcp.json` — MCP config for Claude Code (gitignored, contains keys)

### Files Modified
- `src/whatsapp.js` — message caching, reaction handling, daily message storage, scheduler startup
- `src/services/supabase.js` — daily_messages helpers
- `src/utils/parser.js` — new command parsing for /stats, /todos, /list
- `src/commands/chat.js` — updated system prompt with new features
- `CLAUDE.md` — documented new features and architecture
- `.gitignore` — added .mcp.json
- `package.json` — added @modelcontextprotocol/sdk, zod

### Dependencies Added
- `@modelcontextprotocol/sdk` — MCP protocol for Claude Desktop/Code integration
- `zod` — schema validation for MCP tool parameters

---

## 2026-03 — Initial Release (Phases 1-5)

- WhatsApp bot via Baileys v7 with pairing code auth
- `/save` with smart context expansion for vague text
- `/ask` with semantic search (pgvector + embeddings)
- `/chat` with 20-message conversation memory and image vision
- `/search` with Brave Search API
- `/edit` to modify last saved thought
- `/context`, `/clear`, `/compact` for conversation management
- Deployed on Railway with Supabase auth state persistence
- Allowed users list with phone + LID format support
