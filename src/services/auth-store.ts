import { supabase } from './supabase';
import { proto } from '@whiskeysockets/baileys';
import { BufferJSON, initAuthCreds } from '@whiskeysockets/baileys';
import type { AuthenticationState, SignalDataTypeMap, SignalDataSet } from '@whiskeysockets/baileys';

async function useSupabaseAuthState(): Promise<{ state: AuthenticationState; saveCreds: () => Promise<void> }> {
  const writeData = async (key: string, data: unknown): Promise<void> => {
    const value = JSON.parse(JSON.stringify(data, BufferJSON.replacer));
    await supabase
      .from('auth_state')
      .upsert({ key, value }, { onConflict: 'key' });
  };

  const readData = async (key: string): Promise<any> => {
    const { data } = await supabase
      .from('auth_state')
      .select('value')
      .eq('key', key)
      .single();
    if (!data) return null;
    return JSON.parse(JSON.stringify(data.value), BufferJSON.reviver);
  };

  const removeData = async (key: string): Promise<void> => {
    await supabase.from('auth_state').delete().eq('key', key);
  };

  const creds = (await readData('creds')) || initAuthCreds();

  return {
    state: {
      creds,
      keys: {
        get: async <T extends keyof SignalDataTypeMap>(type: T, ids: string[]) => {
          const result: { [id: string]: SignalDataTypeMap[T] } = {};
          for (const id of ids) {
            const value = await readData(`${type}-${id}`);
            if (value) {
              if (type === 'app-state-sync-key') {
                result[id] = proto.Message.AppStateSyncKeyData.fromObject(value) as unknown as SignalDataTypeMap[T];
              } else {
                result[id] = value;
              }
            }
          }
          return result;
        },
        set: async (data: SignalDataSet) => {
          const tasks: Promise<void>[] = [];
          for (const category in data) {
            const items = data[category as keyof SignalDataSet] as Record<string, unknown>;
            for (const id in items) {
              const value = items[id];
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

export { useSupabaseAuthState };
