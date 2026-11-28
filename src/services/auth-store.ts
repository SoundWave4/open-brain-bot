const { supabase } = require('./supabase');
const { proto } = require('@whiskeysockets/baileys');
const { BufferJSON, initAuthCreds } = require('@whiskeysockets/baileys');

async function useSupabaseAuthState() {
  const writeData = async (key, data) => {
    const value = JSON.parse(JSON.stringify(data, BufferJSON.replacer));
    await supabase
      .from('auth_state')
      .upsert({ key, value }, { onConflict: 'key' });
  };

  const readData = async (key) => {
    const { data } = await supabase
      .from('auth_state')
      .select('value')
      .eq('key', key)
      .single();
    if (!data) return null;
    return JSON.parse(JSON.stringify(data.value), BufferJSON.reviver);
  };

  const removeData = async (key) => {
    await supabase.from('auth_state').delete().eq('key', key);
  };

  const creds = (await readData('creds')) || initAuthCreds();

  return {
    state: {
      creds,
      keys: {
        get: async (type, ids) => {
          const result = {};
          for (const id of ids) {
            const value = await readData(`${type}-${id}`);
            if (value) {
              if (type === 'app-state-sync-key') {
                result[id] = proto.Message.AppStateSyncKeyData.fromObject(value);
              } else {
                result[id] = value;
              }
            }
          }
          return result;
        },
        set: async (data) => {
          const tasks = [];
          for (const category in data) {
            for (const id in data[category]) {
              const value = data[category][id];
              const key = `${category}-${id}`;
              tasks.push(value ? writeData(key, value) : removeData(key));
            }
          }
          await Promise.all(tasks);
        },
      },
    },
    saveCreds: async () => {
      await writeData('creds', creds);
    },
  };
}

module.exports = { useSupabaseAuthState };
