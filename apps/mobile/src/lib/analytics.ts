import { Platform } from 'react-native';

import { usePrefs } from '@/store/prefs';

/**
 * Product analytics (§5.4): PostHog EU, but only when a key is configured, the user has opted in
 * (opt-in, DECISIONS #46), and kid mode is off. No PII and no recording content: events carry a random per-install
 * id (never the account id, email or name) and only whitelisted, non-identifying properties.
 * Sent with plain HTTP, so no third-party SDK identifiers exist in the app at all.
 */
const KEY = process.env.EXPO_PUBLIC_POSTHOG_KEY ?? '';
const HOST = 'https://eu.i.posthog.com';
const ALLOWED_PROPS = new Set([
  'screen',
  'surah',
  'layer',
  'result',
  'source',
  'locale',
  'platform',
]);

function installId(): string {
  const p = usePrefs.getState();
  if (p.installId) return p.installId;
  const id = Array.from({ length: 16 }, () => Math.floor(Math.random() * 16).toString(16)).join('');
  p.set({ installId: id });
  return id;
}

export function analyticsEnabled(): boolean {
  const p = usePrefs.getState();
  return !!KEY && p.analytics && !p.kidMode;
}

export function track(event: string, props: Record<string, string | number | boolean> = {}): void {
  if (!analyticsEnabled()) return;
  const clean = Object.fromEntries(Object.entries(props).filter(([k]) => ALLOWED_PROPS.has(k)));
  void fetch(`${HOST}/capture/`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      api_key: KEY,
      event,
      distinct_id: installId(),
      properties: { ...clean, platform: Platform.OS, $ip: null },
    }),
  }).catch(() => undefined);
}

/** Crash reporting: Sentry joins with the first development build (@sentry/react-native needs
 * native code). Until then errors are only logged locally; nothing leaves the device. */
export function reportError(error: unknown): void {
  if (__DEV__) console.warn('[error]', error);
}
