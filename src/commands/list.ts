import { supabase } from '../services/supabase';

async function handleList(args: string): Promise<string> {
  let limit = 5;
  if (args) {
    const num = parseInt(args, 10);
    if (!isNaN(num) && num >= 1 && num <= 20) {
      limit = num;
    }
  }

  const { data, error } = await supabase
    .from('thoughts')
    .select('content, type, author, topics, created_at')
    .order('created_at', { ascending: false })
    .limit(limit);

  if (error) throw error;
  if (!data || !data.length) {
    return 'No saved thoughts yet.';
  }

  const formatted = data.map((t, i) => {
    const date = new Date(t.created_at).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' });
    const preview = t.content.length > 80 ? t.content.slice(0, 80) + '...' : t.content;
    const topics = t.topics?.length ? t.topics.join(', ') : '';
    return `${i + 1}. [${t.type}] ${preview}\n   ${topics ? topics + ' | ' : ''}${t.author} | ${date}`;
  }).join('\n\n');

  return `*Recent thoughts* (${data.length})\n\n${formatted}`;
}

export { handleList };
