import { generateEmbedding } from '../services/embeddings';
import { searchThoughts } from '../services/supabase';
import { answerQuery } from '../services/claude';

async function handleQuery(question: string): Promise<string> {
  const embedding = await generateEmbedding(question);
  const results = await searchThoughts(embedding, 10);

  if (!results || !results.length) {
    return 'No saved thoughts match your query.';
  }

  return await answerQuery(question, results);
}

export { handleQuery };
