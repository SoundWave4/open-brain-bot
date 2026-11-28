const { supabase } = require('../services/supabase');

async function handleTodos() {
  const { data, error } = await supabase
    .from('thoughts')
    .select('content, action_items, author, created_at')
    .order('created_at', { ascending: false })
    .limit(100);

  if (error) throw error;

  const items = [];
  for (const t of data || []) {
    if (t.action_items && t.action_items.length > 0) {
      for (const item of t.action_items) {
        items.push({ item, author: t.author, date: t.created_at });
      }
    }
  }

  if (items.length === 0) {
    return 'No action items found.';
  }

  const formatted = items.slice(0, 15).map((i, idx) => {
    const date = new Date(i.date).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' });
    return `${idx + 1}. ${i.item}\n   -- ${i.author}, ${date}`;
  }).join('\n\n');

  return `*Action Items* (${items.length} total)\n\n${formatted}`;
}

module.exports = { handleTodos };
