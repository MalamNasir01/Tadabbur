import { createClient, type Session } from '@supabase/supabase-js';
import * as SecureStore from 'expo-secure-store';
import { Platform } from 'react-native';

import { env } from '@/config/env';

/**
 * Session storage. Native: the OS keychain/keystore via expo-secure-store (§6), split into
 * chunks because a single SecureStore value is limited to ~2 KB. Web preview: localStorage.
 */
const CHUNK = 1800;
const secure = {
  async getItem(key: string): Promise<string | null> {
    const n = await SecureStore.getItemAsync(`${key}.n`);
    if (!n) return null;
    const parts = await Promise.all(
      Array.from({ length: Number(n) }, (_, i) => SecureStore.getItemAsync(`${key}.${i}`)),
    );
    return parts.every((p) => p !== null) ? parts.join('') : null;
  },
  async setItem(key: string, value: string): Promise<void> {
    const parts = value.match(new RegExp(`.{1,${CHUNK}}`, 'gs')) ?? [''];
    await Promise.all(parts.map((p, i) => SecureStore.setItemAsync(`${key}.${i}`, p)));
    await SecureStore.setItemAsync(`${key}.n`, String(parts.length));
  },
  async removeItem(key: string): Promise<void> {
    const n = Number((await SecureStore.getItemAsync(`${key}.n`)) ?? 0);
    await Promise.all(
      Array.from({ length: n }, (_, i) => SecureStore.deleteItemAsync(`${key}.${i}`)),
    );
    await SecureStore.deleteItemAsync(`${key}.n`);
  },
};

// A missing key (e.g. CI bundle builds) must not crash the app at start-up.
export const supabase = createClient(env.supabaseUrl, env.supabaseAnonKey || 'missing-anon-key', {
  auth: {
    storage: Platform.OS === 'web' ? undefined : secure,
    persistSession: true,
    autoRefreshToken: true,
    detectSessionInUrl: false,
  },
});

/**
 * Guest first (§12.1): an anonymous Supabase user is created the first time the user does
 * something that must be saved. Signing up later links an identity and keeps the data (M5).
 */
// One guest sign-in at a time: on first launch several screens ask at once, and without this
// each made its own guest account (found in the web test, DECISIONS #80).
let starting: Promise<Session> | null = null;

export async function ensureSession(): Promise<Session> {
  const { data } = await supabase.auth.getSession();
  if (data.session) return data.session;
  starting ??= (async () => {
    try {
      const { data: signed, error } = await supabase.auth.signInAnonymously();
      if (error || !signed.session)
        throw new Error(error?.message ?? 'could not start a guest session');
      return signed.session;
    } finally {
      starting = null;
    }
  })();
  return starting;
}

/** Drop a session the server no longer accepts (e.g. the account was deleted). */
export async function resetSession(): Promise<void> {
  await supabase.auth.signOut({ scope: 'local' });
}
