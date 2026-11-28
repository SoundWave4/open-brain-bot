import type { WebResult } from '../types';

// Shape of the parts of Brave's JSON response the bot reads.
interface BraveResponse {
  web?: { results?: WebResult[] };
}

async function webSearch(query: string, count = 5): Promise<WebResult[]> {
  const url = new URL('https://api.search.brave.com/res/v1/web/search');
  url.searchParams.set('q', query);
  url.searchParams.set('count', String(count));

  const res = await fetch(url, {
    headers: { 'X-Subscription-Token': process.env.BRAVE_API_KEY! },
  });

  if (!res.ok) {
    throw new Error(`Brave search failed: ${res.status} ${res.statusText}`);
  }

  const data = (await res.json()) as BraveResponse;
  const results = (data.web?.results || []).map(r => ({
    title: r.title,
    url: r.url,
    description: r.description,
  }));

  return results;
}

export { webSearch };
