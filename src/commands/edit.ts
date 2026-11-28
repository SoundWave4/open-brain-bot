import { supabase } from '../services/supabase';

async function handleEdit(args: string, author: string): Promise<string> {
  // Parse: /edit type idea  OR  /edit text new text here
  const spaceIdx = args.indexOf(' ');
  if (spaceIdx === -1) {
    return 'Usage: /edit type <new_type> or /edit text <new_text>\nTypes: idea, task, decision, question, reference';
  }

  const field = args.slice(0, spaceIdx).toLowerCase();
  let newValue = args.slice(spaceIdx + 1).trim();

  if (!['type', 'text'].includes(field)) {
    return 'You can edit "type" or "text".\nUsage: /edit type idea';
  }

  // For type, only take the first word
  const validTypes = ['idea', 'task', 'decision', 'question', 'reference'];
  if (field === 'type') {
    newValue = newValue.split(/\s/)[0].toLowerCase();
  }
  if (field === 'type' && !validTypes.includes(newValue)) {
    return `Invalid type. Choose one of: ${validTypes.join(', ')}`;
  }

  // Get the last saved thought by this author
  const { data: thoughts, error: fetchError } = await supabase
    .from('thoughts')
    .select('id, content, type')
    .order('created_at', { ascending: false })
    .limit(1);

  if (fetchError) throw fetchError;
  if (!thoughts || !thoughts.length) {
    return 'No saved thoughts found to edit.';
  }

  const thought = thoughts[0];
  const updateData: { type?: string; content?: string } = {};

  if (field === 'type') {
    updateData.type = newValue.toLowerCase();
  } else {
    updateData.content = newValue;
  }

  const { error: updateError } = await supabase
    .from('thoughts')
    .update(updateData)
    .eq('id', thought.id);

  if (updateError) throw updateError;

  if (field === 'type') {
    return `Updated type: ${thought.type} -> ${newValue.toLowerCase()}`;
  } else {
    const preview = newValue.length > 80 ? newValue.slice(0, 80) + '...' : newValue;
    return `Updated text to: ${preview}`;
  }
}

export { handleEdit };
