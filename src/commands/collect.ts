import { getRecentMessages } from '../services/message-cache';
import { handleChat } from './chat';

async function handleCollect(prompt: string, chatId: string): Promise<string> {
  try {
    const messages = getRecentMessages(chatId, 15);

    if (messages.length === 0) {
      return 'No recent messages to collect. Send some messages first and try again.';
    }

    const formatted = messages
      .map(m => `${m.author}: ${m.text}`)
      .join('\n');

    const fullPrompt = `[Here are the last ${messages.length} messages from the chat]\n${formatted}\n\n${prompt}`;

    return await handleChat(fullPrompt, chatId);
  } catch (err) {
    console.error('[collect] Error:', err);
    return `Collect failed: ${(err as { message?: string }).message}`;
  }
}

export { handleCollect };
