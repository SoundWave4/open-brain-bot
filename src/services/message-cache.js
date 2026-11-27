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

function getRecentMessages(chatId, count = 15) {
  const chatCache = cache.get(chatId);
  if (!chatCache) return [];
  const now = Date.now();
  const messages = [];
  for (const [msgId, msg] of chatCache) {
    if (now - msg.timestamp <= MESSAGE_TTL_MS) {
      messages.push(msg);
    }
  }
  // Map preserves insertion order, so last N are the most recent
  return messages.slice(-count);
}

module.exports = { cacheMessage, getMessage, getRecentMessages };
