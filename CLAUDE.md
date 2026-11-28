# Open Brain - WhatsApp Second Brain Bot

## What This Is
A WhatsApp bot that acts as a shared "second brain" for a friend group. Users save thoughts, ask questions, chat with AI, and search the web — all from WhatsApp.

## Tech Stack
- **Language:** TypeScript, strict mode. `tsc` compiles `src/` to `dist/` (CommonJS output)
- **Runtime:** Node.js
- **WhatsApp:** Baileys v7 (`@whiskeysockets/baileys`) — pairing code method, not QR
- **AI:** Claude Haiku 4.5 (`claude-haiku-4-5-20251001`) for chat, metadata extraction, query answers
- **Embeddings:** OpenAI `text-embedding-ada-002` (1536 dimensions)
- **Database:** Supabase (PostgreSQL + pgvector, HNSW index)
- **Search:** Brave Search API for real-time web results
- **Hosting:** Railway (auto-deploys from GitHub)

## Project Structure
```
src/
  index.ts              # Entry point (loads dotenv, calls startWhatsApp)
  whatsapp.ts           # Baileys socket, message routing, auth, rate limiting
  commands/
    chat.ts             # /chat — conversation with Claude (supports images)
    save.ts             # /save — save thoughts with smart context expansion
    query.ts            # /ask — semantic search over saved thoughts
    search.ts           # /search — Brave web search + Claude summary
    edit.ts             # /edit — modify last saved thought
    stats.ts            # /stats — brain analytics (totals, topics, types, savers)
    todos.ts            # /todos — list action items from saved thoughts
    list.ts             # /list — browse recent thoughts
  services/
    claude.ts           # Claude API: extractMetadata, answerQuery, expandSaveText
    supabase.ts         # Supabase client, saveThought, match_thoughts RPC, daily_messages helpers
    embeddings.ts       # OpenAI embeddings (text-embedding-ada-002)
    brave.ts            # Brave Search API wrapper
    auth-store.ts       # Supabase-backed auth state for Baileys
    message-cache.ts    # In-memory message cache for emoji-react lookups (200/chat, 24h TTL)
    daily-capture.ts    # Daily auto-capture scheduler (4 AM Berlin) + Claude analysis
  utils/
    parser.ts           # Command parser (/save, /ask, /chat, /search, /edit, /stats, /todos, /list, /context, /clear, /compact)
  types.ts              # Shared types: Thought, ChatMessage, ParsedCommand, ThoughtMetadata, ...
  mcp-server.ts         # Standalone MCP server for Claude Desktop / Claude Code
  migrate-auth.ts       # One-time: copy local auth_info_baileys into Supabase
  import-guide.ts       # Bulk import markdown docs into brain (splits into chunks)
dist/                   # Compiled JavaScript (generated, gitignored)
```

## Delegating to Gemini — the subagent pattern

When Opus would otherwise spawn a Sonnet/Haiku Claude subagent, delegate to Gemini instead. Gemini quota is cheap; Opus tokens are not.

**Model preference, in order:**
- `gemini-3.1-flash-preview` — **default**. Fan out 4+ in parallel freely (multiple Bash tool calls in one message).
- `gemini-2.5-pro` — fallback if 3.1 Flash Preview errors.
- `gemini-2.5-flash` — second fallback.
- `gemini-3.1-pro-preview` — when the 1M-token context is genuinely load-bearing (repo-wide audits, many large files in one context).

**Inline Bash call (most jobs):**
```bash
gemini -p "Read src/services/claude.ts and list every exported function with a one-line purpose." -m gemini-3.1-flash-preview
```
Flags: `-p` non-interactive, `-m` pins model, `--approval-mode auto_edit` **required** whenever the prompt writes/edits files (otherwise the call hangs waiting for approval). `-y`/`--yolo` only when shell access is also needed.

**Pasteable prompt for big jobs:** emit a self-contained block prefixed `### <subject>` so Sound Wave can paste it into one of the two Gemini terminals he keeps open. Self-contained = exact file paths, exact question, exact output format.

**Cascade (reader + reasoner) — for audit-style map-reduce jobs:**
```bash
# Step 1 — Flash extracts
gemini -p "List every command handler in src/commands/ with one-line purpose" -m gemini-3.1-flash-preview > /tmp/findings.txt
# Step 2 — Pro reasons over the extraction
gemini -p "$(cat /tmp/findings.txt)

Recommend which handlers share logic worth extracting to a helper." -m gemini-3.1-pro-preview
```
Small model's job = extraction (low judgment). Big model's job = decision (high judgment). Opus reads only the final output — one transaction instead of two.

**Pairing (2 models on 1 task):** reserved for **judgment** work — audits, reviews, hard-to-test changes where "second opinion" is the product. Default for mechanical/surgical work stays **1 agent per task** — pairing on a line-123-A-to-B edit just doubles the diff to reconcile.

**Nested subagents:** the Gemini CLI blocks recursion — a `gemini -p` call can't spawn more Gemini. If a middle orchestration tier is needed, use a Claude subagent via the Agent tool; that subagent can then fire its own `gemini -p` Bash calls. 3-tier orchestration is only worth the complexity for big map-reduce jobs.

**Small-job rule:** under ~10 lines across ≤2 files, just edit directly — writing the prompt + verifying the diff costs more than the edit.

**Never delegate to Gemini:** secrets, `.env`, Railway deploy, the live Supabase DB, Baileys auth/socket lifecycle, or the prompt text fed to Claude (`extractMetadata`/`answerQuery`/`expandSaveText` — wording changes behaviour).

## Commands
| Command | Description |
|---------|-------------|
| `/save <text>` | Save a thought. Claude extracts metadata, OpenAI generates embeddings. Vague text (<=8 words) auto-expands using chat context. |
| `/ask <question>` | Semantic search over saved thoughts. Results injected into chat memory. |
| `/chat <message>` | Talk to the bot. Remembers last 20 messages per chat. Supports image vision (send photo with `/chat` caption). |
| `/search <query>` | Real-time web search via Brave. Results summarized by Claude and injected into chat memory. |
| `/edit <field> <value>` | Edit last saved thought (e.g. `/edit type task`). |
| `/stats` | Brain analytics: total thoughts, this week, top topics, types, most active savers. |
| `/todos` | Show all action items extracted from saved thoughts (up to 15). |
| `/list [n]` | Browse the last N saved thoughts (default 5, max 20). |
| `/context` | Show current conversation history. |
| `/clear` | Wipe conversation history. |
| `/compact` | Summarize conversation to free space while keeping key info. |

## Key Patterns

### Context Injection
Every command injects its results into the per-chat in-memory history so `/chat` can reference them:
- `injectSaveContext()`, `injectQueryContext()`, `injectSearchContext()` in `chat.ts`
- History is keyed by `remoteJid` (group/chat ID), max 20 messages

### Smart Save
When `/save` text is vague (<=8 words), `expandSaveText()` in `claude.ts` uses recent chat history to infer what the user actually meant.

### WhatsApp LID Format
WhatsApp uses LID (Linked ID) format for participant IDs in groups, not phone numbers. When adding new users to `ALLOWED_NUMBERS` in `.env`, you must add BOTH the phone number AND the LID. Check Railway logs for the user's LID when they first message.

## Development

### Run locally
```bash
npm start          # runs `tsc` first (prestart), then node dist/index.js
npm run typecheck  # type errors only, no output files
```
Edit the `.ts` files in `src/`; `dist/` is generated and can be deleted anytime.
Every module that reads `process.env` at load time depends on `import 'dotenv/config'` being the first import in each entry file (`index.ts`, `mcp-server.ts`, `migrate-auth.ts`, `import-guide.ts`).
Requires `.env` with: `SUPABASE_URL`, `SUPABASE_SERVICE_KEY`, `ANTHROPIC_API_KEY`, `OPENAI_API_KEY`, `BRAVE_API_KEY`, `BOT_PHONE_NUMBER`, `ALLOWED_NUMBERS` (see `.env.example`). Phone numbers stay in `.env` so they never reach the repo.

### Deploy
Push to GitHub — Railway auto-deploys. Or manually: `railway deployment redeploy --yes`

### Add a new user
1. Add their phone number to `ALLOWED_NUMBERS` in `.env` (comma-separated)
2. Deploy and have them send a message
3. Check Railway logs for `[AUTH] senderNumber: <LID>`
4. Add the LID to `ALLOWED_NUMBERS` in `.env` too
5. Redeploy

## Emoji-React Save
React to any message with the brain emoji to save it. The bot caches the last 200 messages per chat (24h TTL) for lookups. Only the brain emoji triggers a save — other reactions are ignored.

## Daily Auto-Capture
At 4:00 AM Berlin time, the bot analyzes all non-command messages from the day. If a chat had 5+ messages, Claude picks the 3-5 most interesting things and auto-saves them. Messages are stored in the `daily_messages` Supabase table for persistence across restarts.

## MCP Server
`src/mcp-server.ts` (run with `npm run mcp`, or `node dist/mcp-server.js` after a build) is a standalone MCP server that exposes the brain to Claude Desktop and Claude Code. It runs as a separate process (not part of the WhatsApp bot). Tools: `search_thoughts`, `capture_thought`, `list_thoughts`, `thought_stats`. Configure in Claude Desktop config and Claude Code settings.

## When Reviewing or Auditing Code

Switch gears. Reviews require a different energy than writing code — be thorough, be paranoid, miss nothing.

- **Check every file involved.** Don't stop at the obvious ones. Trace callers, callees, and shared state.
- **Assume bugs exist.** Your job is to find them, not to confirm the code works.
- **Quote the code.** Don't say "there might be a problem." Say exactly which line, what reads, what writes, and what breaks.
- **Rank by real-world impact**, not theoretical severity. A bug that crashes the bot is worse than a memory leak that takes 100 messages to notice.
- **Check error handling everywhere**: What if the WhatsApp connection drops? What if Supabase is down? What if a user sends a 10MB voice note? What if two commands arrive simultaneously?
- **Don't stop early.** If you found 3 bugs, there are probably 10 more. Keep going until you've read every function in scope.

## Rules
- All AI calls use `claude-haiku-4-5-20251001` — do not change model without asking
- Keep WhatsApp responses concise — this is a chat bot, not an essay writer
- Never store API keys in code — use `.env` only
- Rate limit: 1 command per 5 seconds per user (in `whatsapp.ts`)
- Max message length: 2000 chars (enforced in `parser.ts`)
- TypeScript strict mode stays on; prefer a real type over `any`. Shared shapes go in `src/types.ts`
- Auth state is stored in Supabase `auth_state` table (not local files) for Railway persistence
