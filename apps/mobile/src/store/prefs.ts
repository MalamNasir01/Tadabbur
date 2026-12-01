import { create } from 'zustand';
import { createJSONStorage, persist, type StateStorage } from 'zustand/middleware';

import { kv } from '@/lib/storage';

export type Goal = 'understand' | 'memorise' | 'both';
export type ThemePref = 'system' | 'light' | 'dark' | 'highContrast';
export type UiLocale = 'en' | 'ha';

export interface Prefs {
  onboarded: boolean;
  goal: Goal | null;
  dailyMinutes: 5 | 10 | 20;
  locale: UiLocale;
  reminderTime: string; // "HH:MM", local
  theme: ThemePref;
  quranFontSize: number; // 26–48 (§12.3)
  showHausa: boolean; // show the Hausa translation alongside English
  lowData: boolean;
  dailyReminder: boolean;
  bookmarks: string[]; // verse keys; synced to Supabase once sign-in lands (M5)
}

interface PrefsActions {
  set: (patch: Partial<Prefs>) => void;
  toggleBookmark: (verseKey: string) => void;
  reset: () => void;
}

export const DEFAULT_PREFS: Prefs = {
  onboarded: false,
  goal: null,
  dailyMinutes: 5,
  locale: 'en',
  reminderTime: '06:00',
  theme: 'system',
  quranFontSize: 28,
  showHausa: false,
  lowData: false,
  dailyReminder: false,
  bookmarks: [],
};

const storage: StateStorage = {
  getItem: (k) => kv.get(k),
  setItem: (k, v) => kv.set(k, v),
  removeItem: (k) => kv.remove(k),
};

export const usePrefs = create<Prefs & PrefsActions>()(
  persist(
    (set) => ({
      ...DEFAULT_PREFS,
      set: (patch) => set(patch),
      toggleBookmark: (key) =>
        set((s) => ({
          bookmarks: s.bookmarks.includes(key)
            ? s.bookmarks.filter((k) => k !== key)
            : [...s.bookmarks, key],
        })),
      reset: () => set(DEFAULT_PREFS),
    }),
    { name: 'tadabbur.prefs.v1', storage: createJSONStorage(() => storage) },
  ),
);
