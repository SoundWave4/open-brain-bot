import { supabase } from '../services/supabase';
import type { Thought } from '../types';

async function handleStats() {
  const { count: total } = await supabase
    .from('thoughts')
    .select('*', { count: 'exact', head: true });

  const weekAgo = new Date(Date.now() - 7 * 24 * 60 * 60 * 1000).toISOString();
  const { count: thisWeek } = await supabase
    .from('thoughts')
    .select('*', { count: 'exact', head: true })
    .gte('created_at', weekAgo);

  const { data: thoughts } = await supabase
    .from('thoughts')
    .select('topics, type, author');

  const topicCounts: Record<string, number> = {};
  const typeCounts: Record<string, number> = {};
  const authorCounts: Record<string, number> = {};

  for (const t of thoughts || []) {
    if (t.topics) {
      for (const topic of t.topics) {
        topicCounts[topic] = (topicCounts[topic] || 0) + 1;
      }
    }
    if (t.type) {
      typeCounts[t.type] = (typeCounts[t.type] || 0) + 1;
    }
    if (t.author) {
      authorCounts[t.author] = (authorCounts[t.author] || 0) + 1;
    }
  }

  const topTopics = Object.entries(topicCounts)
    .sort((a, b) => b[1] - a[1])
    .slice(0, 5)
    .map(([t, c]) => `  ${t} (${c})`)
    .join('\n') || '  none yet';

  const typeBreakdown = Object.entries(typeCounts)
    .sort((a, b) => b[1] - a[1])
    .map(([t, c]) => `  ${t}: ${c}`)
    .join('\n') || '  none yet';

  const topSavers = Object.entries(authorCounts)
    .sort((a, b) => b[1] - a[1])
    .slice(0, 5)
    .map(([a, c]) => `  ${a}: ${c}`)
    .join('\n') || '  none yet';

  return `*Open Brain Stats*

Total thoughts: ${total || 0}
This week: ${thisWeek || 0}

*Top topics:*
${topTopics}

*By type:*
${typeBreakdown}

*Most active:*
${topSavers}`;
}

export { handleStats };
