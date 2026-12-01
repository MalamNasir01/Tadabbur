/** Web preview only: localStorage stands in for SQLite. Never shipped (app targets iOS/Android). */
function safe<T>(fn: () => T, fallback: T): T {
  try {
    return fn();
  } catch {
    return fallback;
  }
}

export const kv = {
  get: async (key: string) => safe(() => localStorage.getItem(key), null),
  set: async (key: string, value: string) =>
    safe(() => localStorage.setItem(key, value), undefined),
  remove: async (key: string) => safe(() => localStorage.removeItem(key), undefined),
  keys: async () => safe(() => Object.keys(localStorage), [] as string[]),
};
