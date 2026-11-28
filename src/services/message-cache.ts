// src/services/message-cache.js
import type { CachedMessage } from '../types';

const MAX_MESSAGES_PER_CHAT = 200;
const MESSAGE_TTL_MS = 24 * 60 * 60 * 1000; // 24 hours

const cache = new Map<string, Map<string, CachedMessage>>(); // chatId -> Map(msgId -> { text, author, chatId, timestamp })

function cacheMessage(chatId: string, msgId: string, data: { text: string; author: string }): void {
  if (!cache.has(chatId)) {
    cache.set(chatId, new Map());
  }
  const chatCache = cache.get(chatId)!;
  chatCache.set(msgId, { ...data, timestamp: Date.now() });

  // Evict oldest if over limit
  if (chatCache.size > MAX_MESSAGES_PER_CHAT) {
    const oldest = chatCache.keys().next().value!;
    chatCache.delete(oldest);
  }
}

function getMessage(chatId: string, msgId: string): CachedMessage | null {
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

function getRecentMessages(chatId: string, count = 15): CachedMessage[] {
  const chatCache = cache.get(chatId);
  if (!chatCache) return [];
  const now = Date.now();
  const messages: CachedMessage[] = [];
  for (const [msgId, msg] of chatCache) {
    if (now - msg.timestamp <= MESSAGE_TTL_MS) {
      messages.push(msg);
    }
  }
  // Map preserves insertion order, so last N are the most recent
  return messages.slice(-count);
}

export { cacheMessage, getMessage, getRecentMessages };
