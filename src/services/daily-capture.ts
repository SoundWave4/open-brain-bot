// src/services/daily-capture.js
import Anthropic from '@anthropic-ai/sdk';
import { getActiveDailyChats, getDailyMessages, clearDailyMessages, saveThought } from './supabase';
import { extractMetadata } from './claude';
import { generateEmbedding } from './embeddings';
import type { DailyMessage } from '../types';

/** Sends a WhatsApp text message to a chat. */
type SendFunction = (chatId: string, text: string) => Promise<unknown>;

const client = new Anthropic();

async function extractDailyThoughts(messages: DailyMessage[]): Promise<string[]> {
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

  let json = (response.content[0] as Anthropic.TextBlock).text;
  json = json.replace(/^```(?:json)?\s*\n?/i, '').replace(/\n?```\s*$/i, '');
  return JSON.parse(json) as string[];
}

async function runDailyCapture(sendMessage: SendFunction): Promise<void> {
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
      console.error(`[daily-capture] Error processing chat ${chatId}:`, (err as { message?: string }).message);
    }

    await clearDailyMessages(chatId);
  }

  console.log(`[${new Date().toISOString()}] Daily auto-capture complete.`);
}

let sendFn: SendFunction | null = null;

function setSendFunction(fn: SendFunction): void {
  sendFn = fn;
}

function startDailyCaptureScheduler(): void {
  console.log('[daily-capture] Scheduler started (4:00 AM Europe/Berlin)');

  let lastRunDate: string | null = null;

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
      runDailyCapture(sendFn).catch((err: Error) => {
        console.error('[daily-capture] Failed:', err.message);
      });
    }
  }, 60000); // check every minute
}

export { startDailyCaptureScheduler, setSendFunction, runDailyCapture };
