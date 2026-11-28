import 'dotenv/config';
import fs from 'fs';
import path from 'path';
import { extractMetadata } from './services/claude';
import { generateEmbedding } from './services/embeddings';
import { saveThought } from './services/supabase';

const GUIDE_PATH = path.join(__dirname, '..', 'SAMPLEVAULT-GUIDE.md');

function splitIntoChunks(text: string): string[] {
  // Split on --- separators (major sections)
  const rawSections = text.split(/\n---\n/);
  const chunks: string[] = [];

  for (const section of rawSections) {
    const trimmed = section.trim();
    if (!trimmed || trimmed.length < 20) continue;

    // If section is short enough, keep as one chunk
    if (trimmed.length <= 1800) {
      chunks.push(trimmed);
      continue;
    }

    // Split large sections on ## headings
    const subSections = trimmed.split(/\n(?=## )/);
    let current = '';

    for (const sub of subSections) {
      if ((current + '\n\n' + sub).length > 1800 && current.length > 0) {
        chunks.push(current.trim());
        current = sub;
      } else {
        current = current ? current + '\n\n' + sub : sub;
      }
    }
    if (current.trim()) chunks.push(current.trim());
  }

  return chunks;
}

async function importGuide() {
  const text = fs.readFileSync(GUIDE_PATH, 'utf-8');
  const chunks = splitIntoChunks(text);

  console.log(`Split guide into ${chunks.length} chunks`);

  for (let i = 0; i < chunks.length; i++) {
    const chunk = chunks[i];
    console.log(`\n[${i + 1}/${chunks.length}] Saving chunk (${chunk.length} chars)...`);
    console.log(`  Preview: ${chunk.slice(0, 80)}...`);

    try {
      const [metadata, embedding] = await Promise.all([
        extractMetadata(chunk),
        generateEmbedding(chunk),
      ]);

      await saveThought({
        content: chunk,
        embedding,
        author: 'SampleVault Guide',
        topics: metadata.topics || [],
        type: metadata.type || 'reference',
        action_items: metadata.action_items || [],
        people: metadata.people || [],
        group_id: 'samplevault-guide',
      });

      console.log(`  Saved! Type: ${metadata.type}, Topics: ${(metadata.topics || []).join(', ')}`);
    } catch (err) {
      console.error(`  ERROR: ${(err as { message?: string }).message}`);
    }

    // Small delay to avoid rate limits
    await new Promise(r => setTimeout(r, 500));
  }

  console.log('\nDone! All chunks imported.');
}

importGuide().catch(console.error);
