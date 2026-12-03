# Open Brain — a shared second brain on WhatsApp

A WhatsApp bot that a friend group uses as shared memory. You save ideas, decisions and tasks in the group chat, and later find them by asking in plain language. Search works by meaning, so "what colors did we pick?" finds "let's use warm orange tones for the site".

**Demo video:** https://youtube.com/shorts/yjcHZhAcMak

Built by Sound Wave with Claude Code.

## What it does

- **Save** thoughts with `/save`, or react 🧠 to any message to save it
- **Ask** questions over everything saved (semantic search, not keywords)
- **Chat** with an AI that remembers the conversation and can see photos
- **Search** the web and get a short summary in the chat
- **Browse** recent thoughts, open to-dos and stats

## Tech stack

| Part | Choice |
|------|--------|
| Language | TypeScript (strict mode), compiled with `tsc` |
| Runtime | Node.js |
| WhatsApp | [Baileys v7](https://github.com/WhiskeySockets/Baileys), pairing-code login |
| AI | Claude Haiku 4.5: chat, metadata extraction, answers |
| Embeddings | OpenAI `text-embedding-ada-002` (1536 dimensions) |
| Database | Supabase Postgres + pgvector with an HNSW index |
| Web search | Brave Search API |
| Hosting | Railway, or run locally with `npm start` |

## Architecture

```
WhatsApp group
     │  messages
     ▼
whatsapp.ts ── allowlist check, rate limit (1 command / 5 s), command routing
     │
     ├─ /save ──► claude.ts (extract type, topics, people, action items)
     │              └─► embeddings.ts (OpenAI) ──► Supabase `thoughts` (pgvector)
     │
     ├─ /ask ───► embeddings.ts ──► Supabase `match_thoughts` RPC (HNSW, cosine)
     │              └─► claude.ts answers from the matching thoughts
     │
     ├─ /chat ──► Claude with the last 20 messages of this chat
     ├─ /search ► brave.ts ──► Claude summary
     └─ 🧠 react ► message-cache.ts (last 200 messages per chat, 24 h) ──► save flow
```

- **Shared context:** every command writes its result into the chat's memory, so `/chat` can talk about what was just saved, asked or searched.
- **Smart save:** a short, vague save like "/save that idea" is expanded with recent chat history so the thought makes sense later.
- **Login survives restarts:** the WhatsApp session is stored in a Supabase table instead of local files, so a redeploy doesn't need a new login.
- **MCP server:** `src/mcp-server.ts` lets Claude Desktop and Claude Code search and add to the same brain.

## Commands

| Command | What it does |
|---------|--------------|
| `/save <text>` | Save a thought |
| 🧠 reaction | Save the message you reacted to |
| `/ask <question>` | Answer from saved thoughts |
| `/chat <message>` | Talk to the bot (attach a photo with `/chat` as caption) |
| `/search <query>` | Web search with a summary |
| `/collect <prompt>` | Read the last messages in the chat and respond to the prompt |
| `/edit <field> <value>` | Change the last saved thought, e.g. `/edit type task` |
| `/list [n]` | Show the last n thoughts (default 5) |
| `/todos` | Show action items from saved thoughts |
| `/stats` | Totals, top topics, types, most active savers |
| `/context` · `/clear` · `/compact` | Show, wipe or summarize the chat memory |

## Bugs I found and fixed

1. **Friends were rejected in group chats.** WhatsApp identifies group members by a "LID" instead of their phone number, so the allowlist didn't match them. The allowlist now accepts both.
2. **The owner was rejected in private chats.** In a 1-on-1 chat the chat ID belongs to the other person, so the owner's own commands failed the check. Messages sent from the bot's account are now checked against the owner's number.
3. **A failed AI call broke the conversation.** The user's message was added to memory before the Claude call, so a failure left an unanswered message behind and later calls had a broken message order. Memory is now only updated after a successful reply.
4. **🧠 saved the bot's own replies.** The bot runs on the owner's account, so its replies look exactly like the owner's messages. Reacting to a message could save a "Saved!" reply instead of the real text. The bot now records the ID of every message it sends and leaves those out of the cache.
5. **`/edit type` stored whole sentences.** Everything after `type` became the type. It now takes only the first word.
6. **Login was lost on every deploy.** Railway wipes local files on redeploy, so the WhatsApp session moved into Supabase.

## Run it yourself

```bash
npm install
cp .env.example .env   # add your keys, the bot's number and the allowed numbers
npm start              # compiles TypeScript to dist/, then prints a pairing code to enter in WhatsApp
```

Other scripts:

| Script | What it does |
|--------|--------------|
| `npm run build` | Compile `src/` to `dist/` |
| `npm run typecheck` | Check types without writing files |
| `npm run mcp` | Build and start the MCP server |

The main data shapes (`Thought`, `ChatMessage`, `ParsedCommand`, `ThoughtMetadata`) live in `src/types.ts`.

Supabase needs a `thoughts` table with a `vector(1536)` column, the `match_thoughts` function, an `auth_state` table and a `daily_messages` table.

Phone numbers and keys live only in `.env`, which is never committed.
