import { getLocales } from 'expo-localization';
import { createInstance } from 'i18next';
import { initReactI18next } from 'react-i18next';
import { I18nManager } from 'react-native';

import en from './en.json';
import ha from './ha.json';

export const SUPPORTED = ['en', 'ha'] as const;
export type Locale = (typeof SUPPORTED)[number] | 'ar';
const RTL_LOCALES = new Set(['ar']);

export function isRtl(locale: string): boolean {
  return RTL_LOCALES.has(locale);
}

const device = getLocales()[0]?.languageCode ?? 'en';
const initial = (SUPPORTED as readonly string[]).includes(device) ? device : 'en';

const i18n = createInstance();
void i18n.use(initReactI18next).init({
  resources: { en: { translation: en }, ha: { translation: ha } },
  lng: initial,
  fallbackLng: 'en',
  interpolation: { escapeValue: false },
});

// RTL is wired from day one; it applies after a reload when an RTL UI locale is chosen.
I18nManager.allowRTL(true);

export default i18n;
