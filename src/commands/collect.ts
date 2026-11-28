const { getRecentMessages } = require('../services/message-cache');
const { handleChat } = require('./chat');

async function handleCollect(prompt, chatId) {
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
    return `Collect failed: ${err.message}`;
  }
}

module.exports = { handleCollect };
