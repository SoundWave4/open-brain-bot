// src/mcp-server.js
// Standalone MCP server — exposes the Open Brain Supabase database
// as tools for Claude Desktop and Claude Code.
// Launched as a subprocess, communicates via stdin/stdout (stdio transport).
// Uses console.error for logging (stdout is reserved for MCP protocol).
import 'dotenv/config';
import { supabase, saveThought, searchThoughts } from './services/supabase';
import { generateEmbedding } from './services/embeddings';
import { extractMetadata } from './services/claude';
import type { Thought } from './types';

async function main() {
  // Dynamic imports for ESM-only packages
  const { McpServer } = await import('@modelcontextprotocol/sdk/server/mcp.js');
  const { StdioServerTransport } = await import('@modelcontextprotocol/sdk/server/stdio.js');
  const { z } = await import('zod');

  const server = new McpServer({
    name: 'open-brain',
    version: '1.0.0',
  });

  // Tool 1: Search thoughts semantically
  server.registerTool(
    'search_thoughts',
    {
      title: 'Search Thoughts',
      description: 'Search the Open Brain database semantically. Finds saved thoughts by meaning, not just keywords.',
      inputSchema: z.object({
        query: z.string().describe('The search query — what are you looking for?'),
      }),
    },
    async ({ query }) => {
      const embedding = await generateEmbedding(query);
      const results = await searchThoughts(embedding, 10);
      if (!results || results.length === 0) {
        return { content: [{ type: 'text', text: 'No matching thoughts found.' }] };
      }
      const formatted = results.map((t: Thought, i: number) => {
        const date = new Date(t.created_at).toLocaleDateString('en-GB');
        return `${i + 1}. [${t.type}] ${t.content}\n   Author: ${t.author} | Date: ${date} | Topics: ${(t.topics || []).join(', ') || 'none'}`;
      }).join('\n\n');
      return { content: [{ type: 'text', text: `Found ${results.length} thoughts:\n\n${formatted}` }] };
    }
  );

  // Tool 2: Capture a new thought
  server.registerTool(
    'capture_thought',
    {
      title: 'Capture Thought',
      description: 'Save a new thought to the Open Brain database. Claude extracts metadata and OpenAI generates embeddings for semantic search.',
      inputSchema: z.object({
        text: z.string().describe('The thought to save'),
        author: z.string().optional().describe('Who is saving this thought (default: mcp-user)'),
      }),
    },
    async ({ text, author }) => {
      const [metadata, embedding] = await Promise.all([
        extractMetadata(text),
        generateEmbedding(text),
      ]);

      await saveThought({
        content: text,
        embedding,
        author: author || 'mcp-user',
        topics: metadata.topics || [],
        type: metadata.type || 'idea',
        action_items: metadata.action_items || [],
        people: metadata.people || [],
        group_id: 'mcp',
      });

      return {
        content: [{ type: 'text', text: `Saved! Type: ${metadata.type || 'idea'} | Topics: ${(metadata.topics || []).join(', ') || 'none'}` }],
      };
    }
  );

  // Tool 3: List recent thoughts
  server.registerTool(
    'list_thoughts',
    {
      title: 'List Thoughts',
      description: 'Browse the most recent thoughts saved in Open Brain.',
      inputSchema: z.object({
        count: z.number().optional().describe('Number of thoughts to return (default 5, max 20)'),
      }),
    },
    async ({ count }) => {
      const limit = Math.min(Math.max(count || 5, 1), 20);
      const { data, error } = await supabase
        .from('thoughts')
        .select('content, type, author, topics, created_at')
        .order('created_at', { ascending: false })
        .limit(limit);

      if (error) throw error;
      if (!data || !data.length) {
        return { content: [{ type: 'text', text: 'No saved thoughts yet.' }] };
      }

      const formatted = data.map((t, i) => {
        const date = new Date(t.created_at).toLocaleDateString('en-GB');
        return `${i + 1}. [${t.type}] ${t.content}\n   Topics: ${(t.topics || []).join(', ') || 'none'} | ${t.author} | ${date}`;
      }).join('\n\n');

      return { content: [{ type: 'text', text: `Recent thoughts (${data.length}):\n\n${formatted}` }] };
    }
  );

  // Tool 4: Brain stats
  server.registerTool(
    'thought_stats',
    {
      title: 'Thought Stats',
      description: 'Get analytics about the Open Brain: total thoughts, top topics, types, most active savers.',
      inputSchema: z.object({}),
    },
    async () => {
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
        if (t.type) typeCounts[t.type] = (typeCounts[t.type] || 0) + 1;
        if (t.author) authorCounts[t.author] = (authorCounts[t.author] || 0) + 1;
      }

      const topTopics = Object.entries(topicCounts).sort((a, b) => b[1] - a[1]).slice(0, 5);
      const types = Object.entries(typeCounts).sort((a, b) => b[1] - a[1]);
      const savers = Object.entries(authorCounts).sort((a, b) => b[1] - a[1]).slice(0, 5);

      const stats = `Open Brain Stats\n\nTotal: ${total || 0}\nThis week: ${thisWeek || 0}\n\nTop topics: ${topTopics.map(([t, c]) => `${t} (${c})`).join(', ') || 'none'}\nBy type: ${types.map(([t, c]) => `${t}: ${c}`).join(', ') || 'none'}\nMost active: ${savers.map(([a, c]) => `${a}: ${c}`).join(', ') || 'none'}`;
      return { content: [{ type: 'text', text: stats }] };
    }
  );

  const transport = new StdioServerTransport();
  await server.connect(transport);
  console.error('[open-brain-mcp] Server running on stdio');
}

main().catch(err => {
  console.error('[open-brain-mcp] Fatal:', err.message);
  process.exit(1);
});
