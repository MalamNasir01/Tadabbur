import Storage from 'expo-sqlite/kv-store';

/** Small key-value store on SQLite (works in Expo Go and dev builds). */
export const kv = {
  get: (key: string): Promise<string | null> => Storage.getItem(key),
  set: (key: string, value: string): Promise<void> => Storage.setItem(key, value),
  remove: (key: string): Promise<void> => Storage.removeItem(key),
  keys: (): Promise<string[]> => Storage.getAllKeys(),
};
