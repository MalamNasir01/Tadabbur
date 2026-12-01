import Constants from 'expo-constants';
import { Platform } from 'react-native';

/**
 * The API runs on the developer's machine in local development. On a phone (Expo Go) the
 * machine's LAN address comes from the Metro host, so no manual IP setup is needed.
 */
function defaultApiUrl(): string {
  if (Platform.OS === 'web' && typeof window !== 'undefined') {
    return `http://${window.location.hostname}:8000`;
  }
  const host = Constants.expoConfig?.hostUri?.split(':')[0];
  if (host) return `http://${host}:8000`;
  return Platform.OS === 'android' ? 'http://10.0.2.2:8000' : 'http://127.0.0.1:8000';
}

/** Public, bundled settings only. Secrets never belong here (CLAUDE.md §3). */
export const env = {
  supabaseUrl: process.env.EXPO_PUBLIC_SUPABASE_URL ?? 'http://127.0.0.1:54321',
  supabaseAnonKey: process.env.EXPO_PUBLIC_SUPABASE_ANON_KEY ?? '',
  apiUrl: process.env.EXPO_PUBLIC_API_URL || defaultApiUrl(),
  mockMode: (process.env.EXPO_PUBLIC_MOCK_MODE ?? 'true') === 'true',
} as const;
