import { createClient } from '@supabase/supabase-js';
import type { NewThought, Thought, DailyMessage } from '../types';

const supabase = createClient(
  process.env.SUPABASE_URL!,
  process.env.SUPABASE_SERVICE_KEY!
);

async function saveThought(thought: NewThought): Promise<Thought> {
  const { data, error } = await supabase
    .from('thoughts')
    .insert(thought)
    .select();

  if (error) throw error;
  return data[0];
}

async function searchThoughts(embedding: number[], limit = 10): Promise<Thought[]> {
  const { data, error } = await supabase
    .rpc('match_thoughts', {
      query_embedding: embedding,
      match_threshold: 0.5,
      match_count: limit,
    });

  if (error) throw error;
  return data;
}

async function storeDailyMessage(message: { chat_id: string; text: string; author: string }): Promise<void> {
  const { error } = await supabase
    .from('daily_messages')
    .insert(message);
  if (error) throw error;
}

async function getActiveDailyChats(): Promise<string[]> {
  const { data, error } = await supabase
    .from('daily_messages')
    .select('chat_id');
  if (error) throw error;
  return [...new Set((data || []).map((d: { chat_id: string }) => d.chat_id))];
}

async function getDailyMessages(chatId: string): Promise<DailyMessage[]> {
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

async function clearDailyMessages(chatId: string): Promise<void> {
  // Only delete messages older than 3 days (keep recent ones for /collect)
  const threeDaysAgo = new Date(Date.now() - 3 * 24 * 60 * 60 * 1000).toISOString();
  const { error } = await supabase
    .from('daily_messages')
    .delete()
    .eq('chat_id', chatId)
    .lt('created_at', threeDaysAgo);
  if (error) throw error;
}

async function getRecentDailyMessages(chatId: string, limit = 15): Promise<DailyMessage[]> {
  const { data, error } = await supabase
    .from('daily_messages')
    .select('text, author, created_at')
    .eq('chat_id', chatId)
    .order('created_at', { ascending: false })
    .limit(limit);
  if (error) throw error;
  return (data || []).reverse();
}

export { supabase, saveThought, searchThoughts, storeDailyMessage, getActiveDailyChats, getDailyMessages, clearDailyMessages, getRecentDailyMessages };
