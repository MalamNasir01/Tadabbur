/** Public, bundled settings only. Secrets never belong here (CLAUDE.md §3). */
export const env = {
  supabaseUrl: process.env.EXPO_PUBLIC_SUPABASE_URL ?? 'http://127.0.0.1:54321',
  supabaseAnonKey: process.env.EXPO_PUBLIC_SUPABASE_ANON_KEY ?? '',
  apiUrl: process.env.EXPO_PUBLIC_API_URL ?? 'http://127.0.0.1:8000',
  mockMode: (process.env.EXPO_PUBLIC_MOCK_MODE ?? 'true') === 'true',
} as const;
