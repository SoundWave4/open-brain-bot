async function webSearch(query, count = 5) {
  const url = new URL('https://api.search.brave.com/res/v1/web/search');
  url.searchParams.set('q', query);
  url.searchParams.set('count', count);

  const res = await fetch(url, {
    headers: { 'X-Subscription-Token': process.env.BRAVE_API_KEY },
  });

  if (!res.ok) {
    throw new Error(`Brave search failed: ${res.status} ${res.statusText}`);
  }

  const data = await res.json();
  const results = (data.web?.results || []).map(r => ({
    title: r.title,
    url: r.url,
    description: r.description,
  }));

  return results;
}

module.exports = { webSearch };
