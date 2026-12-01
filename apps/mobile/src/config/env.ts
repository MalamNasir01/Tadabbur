import Constants from 'expo-constants';
import { Platform } from 'react-native';

/**
 * The API runs on the developer's machine in local development. On a phone (Expo Go) the
 * machine's LAN address comes from the Metro host, so no manual IP setup is needed.
 */
function devHost(): string {
  if (Platform.OS === 'web' && typeof window !== 'undefined') return window.location.hostname;
  const host = Constants.expoConfig?.hostUri?.split(':')[0];
  if (host) return host;
  return Platform.OS === 'android' ? '10.0.2.2' : '127.0.0.1';
}

/** Public, bundled settings only. Secrets never belong here (CLAUDE.md §3). */
export const env = {
  supabaseUrl: process.env.EXPO_PUBLIC_SUPABASE_URL || `http://${devHost()}:54321`,
  supabaseAnonKey: process.env.EXPO_PUBLIC_SUPABASE_ANON_KEY ?? '',
  apiUrl: process.env.EXPO_PUBLIC_API_URL || `http://${devHost()}:8000`,
  mockMode: (process.env.EXPO_PUBLIC_MOCK_MODE ?? 'true') === 'true',
} as const;
