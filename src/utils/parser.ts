import type { ParsedCommand } from '../types';

const MAX_LENGTH = 2000;

function parseCommand(text: string | null | undefined): ParsedCommand | null {
  if (!text) return null;

  const trimmed = text.trim();

  if (trimmed === '/save') {
    return { command: 'save', text: '', error: 'Usage: /save <your thought>' };
  }
  if (trimmed === '/ask') {
    return { command: 'ask', text: '', error: 'Usage: /ask <your question>' };
  }
  if (trimmed === '/chat') {
    return { command: 'chat', text: '', error: 'Usage: /chat <your message>' };
  }
  if (trimmed === '/search') {
    return { command: 'search', text: '', error: 'Usage: /search <what to look up>' };
  }
  if (trimmed === '/edit') {
    return { command: 'edit', text: '', error: 'Usage: /edit type <new_type> or /edit text <new_text>\nTypes: idea, task, decision, question, reference' };
  }
  if (trimmed === '/collect') {
    return { command: 'collect', text: '', error: 'Usage: /collect <prompt>\nExample: /collect what do you think about this chat?' };
  }

  if (trimmed === '/context') {
    return { command: 'context', text: '' };
  }
  if (trimmed === '/clear') {
    return { command: 'clear', text: '' };
  }
  if (trimmed === '/compact') {
    return { command: 'compact', text: '' };
  }
  if (trimmed === '/stats') {
    return { command: 'stats', text: '' };
  }
  if (trimmed === '/todos') {
    return { command: 'todos', text: '' };
  }
  if (trimmed === '/list') {
    return { command: 'list', text: '' };
  }
  if (trimmed.startsWith('/list ')) {
    return { command: 'list', text: trimmed.slice(6).trim() };
  }

  if (trimmed.startsWith('/save ')) {
    const content = trimmed.slice(6).trim();
    if (content.length > MAX_LENGTH) {
      return { command: 'save', text: content.slice(0, MAX_LENGTH), truncated: true };
    }
    return { command: 'save', text: content };
  }
  if (trimmed.startsWith('/ask ')) {
    const content = trimmed.slice(5).trim();
    if (content.length > MAX_LENGTH) {
      return { command: 'ask', text: content.slice(0, MAX_LENGTH), truncated: true };
    }
    return { command: 'ask', text: content };
  }
  if (trimmed.startsWith('/chat ')) {
    const content = trimmed.slice(6).trim();
    if (content.length > MAX_LENGTH) {
      return { command: 'chat', text: content.slice(0, MAX_LENGTH), truncated: true };
    }
    return { command: 'chat', text: content };
  }
  if (trimmed.startsWith('/search ')) {
    const content = trimmed.slice(8).trim();
    if (content.length > MAX_LENGTH) {
      return { command: 'search', text: content.slice(0, MAX_LENGTH), truncated: true };
    }
    return { command: 'search', text: content };
  }
  if (trimmed.startsWith('/edit ')) {
    const content = trimmed.slice(6).trim();
    return { command: 'edit', text: content };
  }
  if (trimmed.startsWith('/collect ')) {
    const content = trimmed.slice(9).trim();
    if (content.length > MAX_LENGTH) {
      return { command: 'collect', text: content.slice(0, MAX_LENGTH), truncated: true };
    }
    return { command: 'collect', text: content };
  }

  return null;
}

export { parseCommand };
