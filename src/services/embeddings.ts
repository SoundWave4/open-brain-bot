// Shape of the parts of OpenAI's embeddings response the bot reads.
interface EmbeddingResponse {
  data: { embedding: number[] }[];
  error?: { message?: string };
}

async function generateEmbedding(text: string): Promise<number[]> {
  const response = await fetch('https://api.openai.com/v1/embeddings', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'Authorization': `Bearer ${process.env.OPENAI_API_KEY}`,
    },
    body: JSON.stringify({
      model: 'text-embedding-ada-002',
      input: text,
    }),
  });

  const data = (await response.json()) as EmbeddingResponse;
  if (!response.ok) throw new Error(data.error?.message || 'Embedding generation failed');
  return data.data[0].embedding;
}

export { generateEmbedding };
