import Anthropic from '@anthropic-ai/sdk';
import { webSearch } from '../services/brave';
import type { WebResult } from '../types';

const client = new Anthropic();

async function handleSearch(query: string): Promise<string> {
  const results = await webSearch(query);

  if (results.length === 0) {
    return `No results found for "${query}".`;
  }

  const context = results
    .map((r: WebResult, i: number) => `${i + 1}. ${r.title}\n   ${r.url}\n   ${r.description}`)
    .join('\n\n');

  const response = await client.messages.create({
    model: 'claude-haiku-4-5-20251001',
    max_tokens: 1000,
    messages: [
      {
        role: 'user',
        content: `Based on these web search results, give a concise WhatsApp-friendly answer to: "${query}"

Search results:
${context}

Rules:
- Be concise and direct
- Include relevant links when useful
- If results are news/updates, summarize the key points
- Don't repeat the question back`,
      },
    ],
  });

  return (response.content[0] as Anthropic.TextBlock).text;
}

export { handleSearch };
