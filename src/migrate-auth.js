// One-time script: copies local auth_info_baileys to Supabase
require('dotenv').config();
const fs = require('fs');
const path = require('path');
const { createClient } = require('@supabase/supabase-js');

const supabase = createClient(
  process.env.SUPABASE_URL,
  process.env.SUPABASE_SERVICE_KEY
);

async function migrate() {
  const authDir = path.join(__dirname, '..', 'auth_info_baileys');
  if (!fs.existsSync(authDir)) {
    console.log('No auth_info_baileys folder found. Run the bot locally first.');
    return;
  }

  const files = fs.readdirSync(authDir).filter(f => f.endsWith('.json'));
  console.log(`Found ${files.length} auth files to migrate...`);

  for (const file of files) {
    const key = file.replace('.json', '');
    const raw = fs.readFileSync(path.join(authDir, file), 'utf-8');
    const value = JSON.parse(raw);

    const { error } = await supabase
      .from('auth_state')
      .upsert({ key, value }, { onConflict: 'key' });

    if (error) {
      console.error(`Failed to migrate ${key}:`, error.message);
    } else {
      console.log(`Migrated: ${key}`);
    }
  }

  console.log('Done! Auth state is now in Supabase.');
}

migrate();
