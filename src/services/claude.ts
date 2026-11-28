import Anthropic from '@anthropic-ai/sdk';
import type { ThoughtMetadata, Thought, ChatMessage } from '../types';

const client = new Anthropic();

async function extractMetadata(text: string): Promise<ThoughtMetadata> {
  const response = await client.messages.create({
    model: 'claude-haiku-4-5-20251001',
    max_tokens: 300,
    messages: [
      {
        role: 'user',
        content: `Extract metadata from this thought. Return ONLY valid JSON with these fields:
- "topics": array of topic tags (e.g. ["UI", "monetization"])
- "type": one of "idea", "task", "decision", "question", "reference"
  - "idea" = new concept, suggestion, or creative thought (DEFAULT — use this when unsure)
  - "task" = something that needs to be done
  - "decision" = a choice that was made
  - "question" = something being asked
  - "reference" = a pure factual note with no opinion or creativity
- "action_items": array of action items (or empty array)
- "people": array of mentioned people names (or empty array)

Thought: "${text}"`,
      },
    ],
  });

  let json = (response.content[0] as Anthropic.TextBlock).text;
  // Strip markdown code fences if present
  json = json.replace(/^```(?:json)?\s*\n?/i, '').replace(/\n?```\s*$/i, '');
  return JSON.parse(json) as ThoughtMetadata;
}

async function answerQuery(question: string, relevantThoughts: Thought[]): Promise<string> {
  const context = relevantThoughts
    .map((t: Thought) => `- [${t.author}, ${new Date(t.created_at).toLocaleDateString()}]: ${t.content}`)
    .join('\n');

  const response = await client.messages.create({
    model: 'claude-haiku-4-5-20251001',
    max_tokens: 1000,
    system: `You are "Open Brain" — a personal WhatsApp bot that acts as a second brain. You work in any chat (1-on-1 or group). You're powered by Claude (Anthropic AI) with a Supabase database using vector embeddings for smart semantic search.

Users interact with you via commands:
- /save <text> — Save a thought/idea. You (Claude) extract metadata (type, tags, priority) and OpenAI generates embeddings for semantic search. Stored in Supabase with pgvector.
- /ask <text> — Search saved thoughts by meaning (not just keywords) and get an answer. That's what's happening right now.
- /chat <message> — Have a conversation with you. You remember the last 20 messages per chat.
- /search <text> — Search the internet in real-time using Brave Search.
- /edit <field> <value> — Edit the most recently saved thought.
- /context — Show current conversation memory.
- /clear — Wipe conversation memory.
- /compact — Summarize conversation memory to free up space while keeping key info.

You answer questions based on the user's saved thoughts below. Be concise, friendly, and reference specific saved thoughts when relevant. If the saved thoughts don't contain enough info to answer, say so honestly. If the user asks what you are or what you can do, explain your capabilities.`,
    messages: [
      {
        role: 'user',
        content: `Here are the group's saved thoughts:\n${context}\n\nQuestion: ${question}`,
      },
    ],
  });

  return (response.content[0] as Anthropic.TextBlock).text;
}

async function expandSaveText(text: string, history: ChatMessage[]): Promise<string | null> {
  const recentHistory = history.slice(-10).map(m => `${m.role}: ${m.content}`).join('\n');

  const response = await client.messages.create({
    model: 'claude-haiku-4-5-20251001',
    max_tokens: 500,
    messages: [
      {
        role: 'user',
        content: `The user said "/save ${text}" in a WhatsApp bot. Their save text is vague and probably refers to something from the recent conversation.

Recent conversation:
${recentHistory}

Figure out what the user actually wants to save based on context. Return ONLY the expanded content to save — no explanation, no commands, no markdown fences. If the conversation contains multiple items they want saved, combine them into one clear note. If the text is already clear and self-contained, return it as-is.`,
      },
    ],
  });

  const expanded = (response.content[0] as Anthropic.TextBlock).text.trim();
  // Only use expanded if it's meaningfully longer
  return expanded.length > text.length ? expanded : null;
}

export { extractMetadata, answerQuery, expandSaveText };
