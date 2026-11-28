const { extractMetadata, expandSaveText } = require('../services/claude');
const { generateEmbedding } = require('../services/embeddings');
const { saveThought } = require('../services/supabase');
const { getHistory } = require('./chat');

async function handleSave(text, author, groupId) {
  // If the text is vague/short and there's chat history, use Claude to expand it
  let contentToSave = text;
  const history = getHistory(groupId);
  if (history.length > 0 && text.split(/\s+/).length <= 8) {
    const expanded = await expandSaveText(text, history);
    if (expanded) contentToSave = expanded;
  }

  const [metadata, embedding] = await Promise.all([
    extractMetadata(contentToSave),
    generateEmbedding(contentToSave),
  ]);

  await saveThought({
    content: contentToSave,
    embedding,
    author,
    topics: metadata.topics || [],
    type: metadata.type || 'idea',
    action_items: metadata.action_items || [],
    people: metadata.people || [],
    group_id: groupId,
  });

  const topicsStr = metadata.topics?.length ? metadata.topics.join(', ') : 'none';
  const actionsStr = metadata.action_items?.length ? metadata.action_items.join(', ') : 'none';
  const preview = contentToSave.length > 100 ? contentToSave.slice(0, 100) + '...' : contentToSave;

  return `Saved!\nType: ${metadata.type || 'idea'}\nTopics: ${topicsStr}\nAction items: ${actionsStr}\n\n"${preview}"`;
}

module.exports = { handleSave };
