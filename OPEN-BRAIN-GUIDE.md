# Open Brain — Complete Guide

> **Last updated:** April 1, 2026
> **Created by:** Sound Wave (Saba)
> **Built with:** Claude Code (AI)

---

## What Is Open Brain?

Open Brain is a **WhatsApp bot** that acts as a **shared second brain** for our friend group. Think of it as a group notebook that never forgets — you can throw ideas, decisions, tasks, and random thoughts at it, and later search through everything using natural language.

It's not just keyword matching — it understands **meaning**. So if you saved "we should use warm orange tones for the website" and later ask "what colors did we pick?", it will find it even though you never said "colors" in the original message.

**Who can use it:** Only whitelisted phone numbers — currently Saba, Friend A, Friend B, and one more friend.

**Where it runs:** 24/7 on Railway (cloud server). As long as the bot is online, you can message it anytime.

---

## All Commands

| Command | What it does | Example |
|---------|-------------|---------|
| `/save <text>` | Save a thought, idea, task, or decision | `/save We decided to use Stripe for payments` |
| `/ask <question>` | Search everything saved using a question | `/ask What did we decide about payments?` |
| `/chat <message>` | Have a conversation with the bot | `/chat Hey, what can you help me with?` |
| `/search <query>` | Search the real internet (Google-style) | `/search best free audio hosting 2026` |
| `/edit <field> <value>` | Edit the most recently saved thought | `/edit type decision` |
| `/context` | See the bot's current conversation memory | `/context` |
| `/clear` | Wipe the bot's conversation memory | `/clear` |
| `/compact` | Compress conversation memory into a summary | `/compact` |

---

## Detailed Command Guide

### /save — Save a Thought

**Usage:** `/save <your text here>`

**What happens when you save something:**
1. The bot reads your text
2. If your message is short (8 words or fewer) and you've been chatting, it uses your recent conversation as context to expand what you meant
3. **Claude AI** (the same AI behind this bot) analyzes your text and extracts:
   - **Type** — is this an `idea`, `task`, `decision`, `question`, or `reference`?
   - **Topics** — what subjects does it cover? (e.g., "payments", "design", "marketing")
   - **Action items** — any to-dos mentioned? (e.g., "set up Stripe account")
   - **People** — anyone mentioned by name?
4. **OpenAI** turns your text into a mathematical "fingerprint" (called an embedding) — this is what makes semantic search work later
5. Everything gets stored in the database with your name and timestamp

**Example:**
```
You: /save We decided that melody loops get 25-50% publishing rights 
     and one-shots are royalty-free fixed price

Bot: ✅ Saved!
     📝 Type: decision
     🏷️ Topics: licensing, melody loops, one-shots, publishing rights
     ✅ Actions: none
```

**Smart expansion example:**
```
(After discussing website redesign in /chat)
You: /save that idea about the homepage

Bot: [Expands "that idea" using your recent chat context]
     ✅ Saved!
     📝 Type: idea
     🏷️ Topics: homepage, redesign, hero section
```

**Tips:**
- Be as detailed as you want — more detail = better search results later
- Short notes work too — the bot will try to expand them from context
- Save decisions right when they're made so they don't get lost
- The bot remembers WHO saved each thought, so you can ask "what did Friend A save?"

**Max length:** 2,000 characters per save

---

### /ask — Search Your Saved Thoughts

**Usage:** `/ask <your question>`

**What happens when you ask something:**
1. Your question gets turned into the same kind of mathematical fingerprint as saved thoughts
2. The database finds the **10 most similar** saved thoughts (by meaning, not keywords!)
3. Claude reads all matching thoughts and writes you a clear answer based on what was saved
4. The question and answer also get added to your chat memory (so `/chat` knows about it)

**Example:**
```
You: /ask What licensing model are we using?

Bot: Based on what's been saved, you decided on a split model:
     - Melody loops get publishing rights (25-50%)
     - One-shots and drums are royalty-free at a fixed price
     (Saved by Saba on March 15, 2026)
```

**How semantic search works (simple version):**
- Traditional search: looks for exact words → "licensing" only finds messages with the word "licensing"
- Semantic search: understands meaning → "licensing" finds messages about "publishing rights", "royalty-free", "usage terms" even if they never used the word "licensing"

**Tips:**
- Ask natural questions like you'd ask a friend
- "What did we decide about X?" works great
- "Show me everything about Y" also works
- If the bot says "I don't have information about that" — it means nobody saved anything related yet

**Similarity threshold:** The bot only returns results that are at least 50% similar to your question. If your search is too vague, you might not get results.

---

### /chat — Conversation Mode

**Usage:** `/chat <your message>`

**What it does:**
- Have a back-and-forth conversation with the bot
- The bot remembers your last **20 messages** (10 from you, 10 from it) per chat
- It knows about your recent `/ask` and `/save` activity in that chat
- It knows what Open Brain is and can explain its own features

**Example:**
```
You: /chat Hey, can you help me brainstorm names for a sample pack?

Bot: Sure! What genre or vibe are you going for? That'll help me 
     suggest names that fit.

You: /chat Dark cinematic stuff, think Hans Zimmer meets trap

Bot: Here are some ideas:
     - "Dark Score" 
     - "Shadows & 808s"
     - "Noir Cinema"
     - "The Dark Arrangement"
     ...
```

**Important:** Chat memory lives in the server's RAM. If the bot restarts (server update, crash, etc.), chat memory is lost. Use `/compact` to save a summary before that happens, or `/save` important things from the conversation.

---

### /search — Web Search

**Usage:** `/search <what you want to find on the internet>`

**What it does:**
1. Searches the real internet using Brave Search (like Google but privacy-focused)
2. Gets the top 5 results
3. Claude reads them and gives you a summary with relevant links

**Example:**
```
You: /search best free DAWs for beginners 2026

Bot: Here's what I found:
     
     The most recommended free DAWs for beginners in 2026:
     
     1. **Bandlab** — Fully free, browser-based, great for collaboration
        🔗 https://bandlab.com
     
     2. **LMMS** — Open source, similar to FL Studio
        🔗 https://lmms.io
     ...
```

**Tips:**
- Good for quick research without leaving WhatsApp
- Results are from the live internet, not from your saved thoughts
- Use `/ask` for your own saved stuff, `/search` for the internet

**Added:** April 1, 2026

---

### /edit — Edit a Saved Thought

**Usage:**
- `/edit type <new_type>` — Change the type of the last saved thought
- `/edit text <new_text>` — Change the content of the last saved thought

**Valid types:** `idea`, `task`, `decision`, `question`, `reference`

**Example:**
```
You: /save Call Friend B about the sample pack collab
Bot: ✅ Saved! Type: idea ...

You: /edit type task
Bot: ✅ Updated type: idea → task
```

**Limitations:**
- Only edits the **most recent** saved thought (you can't pick a specific one by ID)
- Can only change `type` or `text` — not topics, author, or other metadata
- If you need to fix something older, save a corrected version instead

---

### /context — View Conversation Memory

**Usage:** `/context`

**What it shows:**
- How many messages are in the bot's memory for this chat
- The full conversation history (user messages + bot replies)
- Any `/ask` or `/save` results that were injected into memory

**Use this when:** You want to see what the bot "remembers" from your recent conversation before asking it something.

---

### /clear — Wipe Conversation Memory

**Usage:** `/clear`

**What it does:**
- Completely erases the bot's conversation memory for this chat
- The bot starts fresh — no memory of previous `/chat` messages
- Does NOT delete saved thoughts (those are permanent in the database)

**Use this when:** The conversation has gone off-track and you want a clean slate.

---

### /compact — Compress Conversation Memory

**Usage:** `/compact`

**What it does:**
1. Takes all 20 messages in memory
2. Asks Claude to create a concise summary
3. Replaces the full history with just the summary
4. Frees up space for more conversation

**Use this when:**
- The bot's memory is getting full (20 messages)
- You want to keep the gist of the conversation without all the details
- Before the server might restart (preserves context in compressed form)

**Example:**
```
You: /compact

Bot: ✅ Conversation compacted! Summary:
     "Discussion about sample pack licensing. Decided on split model 
     with publishing rights for melodies and fixed pricing for one-shots. 
     Also brainstormed pack names for a dark cinematic collection."
```

---

## How It Works Under the Hood

### The Tech Stack (Simple Explanation)

| Component | What it does | Why we use it |
|-----------|-------------|---------------|
| **Node.js** | The programming language/runtime | It's what the bot is written in |
| **Baileys** | WhatsApp connection library | Lets the bot read and send WhatsApp messages |
| **Claude Haiku 4.5** | AI brain | Extracts metadata, answers questions, has conversations |
| **OpenAI Embeddings** | Text → numbers converter | Turns text into mathematical fingerprints for search |
| **Supabase** | Database (PostgreSQL + pgvector) | Stores all saved thoughts + enables vector search |
| **Brave Search** | Web search engine | Powers the `/search` command |
| **Railway** | Cloud hosting | Keeps the bot running 24/7 |

### How Saving Works (Technical Flow)

```
You type: /save We should launch the sample pack on Friday

Step 1: Parser checks the message format ✓
Step 2: Claude reads the text and extracts:
        → type: "decision"
        → topics: ["sample pack", "launch", "timeline"]
        → action_items: ["launch sample pack on Friday"]
        → people: []

Step 3: OpenAI converts the text into a 1,536-number fingerprint
        → [0.023, -0.041, 0.089, ... 1,533 more numbers]

Step 4: Everything gets stored in the database:
        → content, embedding, author, topics, type, 
          action items, people, timestamp, group ID

Step 5: Bot sends confirmation back to WhatsApp
```

### How Searching Works (Technical Flow)

```
You type: /ask When are we launching?

Step 1: OpenAI converts your question into a fingerprint
        → [0.018, -0.037, 0.092, ... 1,533 more numbers]

Step 2: Database compares your question's fingerprint against 
        ALL saved thoughts using cosine similarity
        → Finds the 10 closest matches above 50% similarity

Step 3: Claude reads the matching thoughts and writes an answer:
        "Based on what was saved, you decided to launch the 
         sample pack on Friday."
         (Saved by Saba on March 28, 2026)

Step 4: Answer gets sent back to WhatsApp
```

### How Chat Memory Works

```
Each WhatsApp chat (group or 1-on-1) gets its own memory slot:

[Chat: Group "Music Crew"]
├── Message 1: user "Hey what's up" 
├── Message 2: bot "Hey! I'm Open Brain..."
├── Message 3: user "What can you do?"
├── Message 4: bot "I can save ideas..."
├── ...
└── Message 20: (oldest messages get removed when full)

When you /ask or /save, the result also gets injected here,
so /chat knows about your recent queries and saves.
```

---

## Security & Access

### Who Can Use the Bot

Only whitelisted phone numbers can interact with the bot. Everyone else is ignored.

**Current authorized users (as of April 1, 2026):**
- Saba (Sound Wave) — bot owner
- Friend A
- Friend B
- 1 additional friend

Each person is identified by their phone number AND their WhatsApp LID (a unique device ID). Both are whitelisted so the bot works regardless of how WhatsApp identifies you.

### Rate Limiting

To prevent spam and save API costs:
- **1 command every 5 seconds** per user
- If you send commands too fast: "Slow down! Wait a few seconds between commands."

### Data Privacy

- All saved thoughts are stored in a private Supabase database
- Only whitelisted users can read or write data
- The database is not publicly accessible
- API keys are stored as environment variables (not in the code)
- No messages are logged permanently beyond what you explicitly `/save`

---

## Development Timeline

Here's the complete history of when each feature was built, from newest to oldest:

### April 2026

| Date | Change |
|------|--------|
| **Apr 1** | Added `/search` command (Brave Search API). Renamed `/query` to `/ask` for clarity. |

### March 2026

| Date | Change |
|------|--------|
| **Mar 28** | Added Friend B's phone number + LID to allowed users. Made `/save` context-aware (expands short notes using recent chat). Save results now injected into chat memory. |
| **Mar 13** | Added a friend's LID to the allowed list. |
| **Mar 6** | Major feature day: Added `/context`, `/clear`, `/compact` commands. Added Friend A's phone number. Added conversation memory to `/chat`. Made `/ask` results inject into chat memory. Fixed `/edit type` parsing. Updated system prompts so bot knows its own architecture. Added debug logging for 1-on-1 chat issues. Fixed auth for direct messages. |
| **Mar 5** | First group testing day: Added LID format support (WhatsApp sometimes uses LIDs instead of phone numbers). Improved the bot's identity/personality. Added Supabase auth storage for Railway deployment. Diagnosed and fixed auth issues. |

### February 2026

| Date | Change |
|------|--------|
| **Feb 25** | Added `/chat` and `/edit` commands. Improved type classification for saved thoughts. |

### January 2026

| Date | Change |
|------|--------|
| **Jan 2026** | Initial build: `/save` and `/query` commands. WhatsApp connection via Baileys. Supabase database setup with pgvector. OpenAI embeddings integration. Claude metadata extraction. Basic auth (phone number whitelist). Deployed to Railway. |

---

## Common Questions

### "What's the difference between /ask and /search?"
- `/ask` searches **your saved thoughts** (stuff you and friends have `/save`d)
- `/search` searches **the internet** (like Googling something)

### "Can I save things in group chats AND private chats?"
Yes! The bot works in any chat where it's present. Each chat has its own conversation memory, but saved thoughts go to the same database — so `/ask` finds everything regardless of where it was saved.

### "What happens if the bot restarts?"
- **Saved thoughts:** Safe. They're in the database permanently.
- **Chat memory:** Lost. It's stored in RAM. Use `/compact` to preserve context.
- **Auth:** Safe. Stored in Supabase so the bot reconnects automatically.

### "Is there a limit to how much I can save?"
No hard limit on the number of thoughts. Each message can be up to 2,000 characters.

### "Can I delete a saved thought?"
Not yet — there's no `/delete` command. You can `/edit` the most recent one, but older thoughts stay in the database.

### "What AI model does it use?"
- **Claude Haiku 4.5** for understanding text, extracting metadata, and conversations (fast and cheap)
- **OpenAI text-embedding-ada-002** for creating search fingerprints
- Both are paid APIs — Saba covers the costs

### "Why does the bot sometimes not respond?"
Possible reasons:
1. Your phone number/LID isn't whitelisted — ask Saba to add you
2. You're sending commands too fast (5-second cooldown)
3. The bot server is down or restarting on Railway
4. The message format is wrong (must start with `/`)

### "Can the bot read all my WhatsApp messages?"
No. The bot only processes messages that start with a `/` command. All other messages are ignored and not logged.

---

## Tips & Best Practices

1. **Save decisions immediately** — Don't wait. When the group agrees on something, `/save` it right away.

2. **Be specific when saving** — "/save use Stripe" is less useful than "/save We decided to use Stripe for payments because it supports Connect for seller payouts"

3. **Use /ask before meetings** — Quickly recall what was discussed/decided about a topic.

4. **Use /compact regularly** — If you're having a long `/chat` conversation, compact it before the bot's memory fills up.

5. **Save in any language** — The AI understands multiple languages. Save in whatever is natural.

6. **Tag people when saving** — "Friend A will handle the design" helps when searching later for who's doing what.

---

## Bot Identity

- **Name:** Open Brain
- **Phone number:** private (set in `.env` as `BOT_PHONE_NUMBER`)
- **Hosted on:** Railway (24/7)
- **Built by:** Sound Wave + Claude Code
- **Bot personality:** Helpful, concise, conversational. Knows its own architecture and can explain how it works if you `/chat` with it.

---

*This guide describes Open Brain as of April 1, 2026. New features and changes will be added to the Development Timeline section.*
