const { createClient } = require('@supabase/supabase-js');

const supabase = createClient(
  process.env.SUPABASE_URL,
  process.env.SUPABASE_SERVICE_KEY
);

async function saveThought(thought) {
  const { data, error } = await supabase
    .from('thoughts')
    .insert(thought)
    .select();

  if (error) throw error;
  return data[0];
}

async function searchThoughts(embedding, limit = 10) {
  const { data, error } = await supabase
    .rpc('match_thoughts', {
      query_embedding: embedding,
      match_threshold: 0.5,
      match_count: limit,
    });

  if (error) throw error;
  return data;
}

async function storeDailyMessage(message) {
  const { error } = await supabase
    .from('daily_messages')
    .insert(message);
  if (error) throw error;
}

async function getActiveDailyChats() {
  const { data, error } = await supabase
    .from('daily_messages')
    .select('chat_id');
  if (error) throw error;
  return [...new Set((data || []).map(d => d.chat_id))];
}

async function getDailyMessages(chatId) {
  const oneDayAgo = new Date(Date.now() - 24 * 60 * 60 * 1000).toISOString();
  const { data, error } = await supabase
    .from('daily_messages')
    .select('text, author, created_at')
    .eq('chat_id', chatId)
    .gte('created_at', oneDayAgo)
    .order('created_at', { ascending: true });
  if (error) throw error;
  return data || [];
}

async function clearDailyMessages(chatId) {
  // Only delete messages older than 3 days (keep recent ones for /collect)
  const threeDaysAgo = new Date(Date.now() - 3 * 24 * 60 * 60 * 1000).toISOString();
  const { error } = await supabase
    .from('daily_messages')
    .delete()
    .eq('chat_id', chatId)
    .lt('created_at', threeDaysAgo);
  if (error) throw error;
}

async function getRecentDailyMessages(chatId, limit = 15) {
  const { data, error } = await supabase
    .from('daily_messages')
    .select('text, author, created_at')
    .eq('chat_id', chatId)
    .order('created_at', { ascending: false })
    .limit(limit);
  if (error) throw error;
  return (data || []).reverse();
}

module.exports = { supabase, saveThought, searchThoughts, storeDailyMessage, getActiveDailyChats, getDailyMessages, clearDailyMessages, getRecentDailyMessages };
