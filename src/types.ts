// Shared shapes used across the bot. Types only: nothing here runs.

/** The kinds of thought Claude can assign in extractMetadata. */
export type ThoughtType = 'idea' | 'task' | 'decision' | 'question' | 'reference';

/**
 * What extractMetadata gets back from Claude (parsed JSON).
 * Every field is optional because the model can leave one out,
 * which is why callers use fallbacks like `metadata.topics || []`.
 */
export interface ThoughtMetadata {
  topics?: string[];
  type?: string;
  action_items?: string[];
  people?: string[];
}

/** A row to insert into the Supabase `thoughts` table. */
export interface NewThought {
  content: string;
  embedding: number[];
  author: string;
  topics: string[];
  type: string;
  action_items: string[];
  people: string[];
  group_id: string;
}

/** A thought as read back from Supabase (by `match_thoughts` or a select). */
export interface Thought {
  id?: string;
  content: string;
  author: string;
  type: string;
  topics: string[] | null;
  action_items?: string[] | null;
  people?: string[] | null;
  group_id?: string;
  created_at: string;
  similarity?: number;
}

/** One entry of the per-chat conversation memory used by /chat. */
export interface ChatMessage {
  role: 'user' | 'assistant';
  content: string;
}

/** Every command the parser understands. */
export type CommandName =
  | 'save' | 'ask' | 'chat' | 'search' | 'edit' | 'collect'
  | 'context' | 'clear' | 'compact' | 'stats' | 'todos' | 'list';

/** What parseCommand returns for a message that starts with a known command. */
export interface ParsedCommand {
  command: CommandName;
  text: string;
  /** Usage hint to send back when the command was given without text. */
  error?: string;
  /** True when the text was cut to the 2000-character limit. */
  truncated?: boolean;
}

/** A message kept in the in-memory cache for brain-react and /collect. */
export interface CachedMessage {
  text: string;
  author: string;
  timestamp: number;
}

/** A row of the Supabase `daily_messages` table, as selected. */
export interface DailyMessage {
  text: string;
  author: string;
  created_at: string;
}

/** One Brave search result, reduced to what the bot uses. */
export interface WebResult {
  title: string;
  url: string;
  description: string;
}
