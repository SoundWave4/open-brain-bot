const { generateEmbedding } = require('../services/embeddings');
const { searchThoughts } = require('../services/supabase');
const { answerQuery } = require('../services/claude');

async function handleQuery(question) {
  const embedding = await generateEmbedding(question);
  const results = await searchThoughts(embedding, 10);

  if (!results || !results.length) {
    return 'No saved thoughts match your query.';
  }

  return await answerQuery(question, results);
}

module.exports = { handleQuery };
