import { File, Paths } from 'expo-file-system';
import * as Sharing from 'expo-sharing';
import { Platform } from 'react-native';

import { env } from '@/config/env';
import { DEFAULT_PREFS, usePrefs } from '@/store/prefs';

import { kv } from './storage';
import { ensureSession, resetSession, supabase } from './supabase';

export type ConsentType = 'save_audio' | 'donate_audio' | 'teacher_share' | 'analytics' | 'parent';

export async function myConsents(): Promise<Set<ConsentType>> {
  const s = await ensureSession();
  const { data } = await supabase
    .from('consents')
    .select('type')
    .eq('user_id', s.user.id)
    .is('revoked_at', null);
  return new Set((data ?? []).map((r) => r.type as ConsentType));
}

/** Each consent is a separate, revocable record (§5.4). Revoking keeps the history. */
export async function setConsent(type: ConsentType, on: boolean): Promise<void> {
  const s = await ensureSession();
  if (on) {
    const current = await myConsents();
    if (!current.has(type)) await supabase.from('consents').insert({ user_id: s.user.id, type });
  } else {
    await supabase
      .from('consents')
      .update({ revoked_at: new Date().toISOString() })
      .eq('user_id', s.user.id)
      .eq('type', type)
      .is('revoked_at', null);
  }
}

export async function myProfile(): Promise<{
  display_name: string | null;
  kid_mode: boolean;
  email: string | null;
  isGuest: boolean;
}> {
  const s = await ensureSession();
  const { data } = await supabase
    .from('profiles')
    .select('display_name, kid_mode')
    .eq('id', s.user.id)
    .single();
  return {
    display_name: data?.display_name ?? null,
    kid_mode: !!data?.kid_mode,
    email: s.user.email ?? null,
    isGuest: !!s.user.is_anonymous,
  };
}

export async function setDisplayName(name: string): Promise<void> {
  const s = await ensureSession();
  const { error } = await supabase
    .from('profiles')
    .update({ display_name: name.trim().slice(0, 80) || null })
    .eq('id', s.user.id);
  if (error) throw error;
}

/**
 * Kid mode (§5.4): needs a parent's confirmation, recorded as a `parent` consent. It turns off
 * circles, Ask and free-text sharing, and analytics, everywhere (server checks it too).
 */
export async function setKidMode(on: boolean): Promise<void> {
  const s = await ensureSession();
  if (on) await setConsent('parent', true);
  const { error } = await supabase
    .from('profiles')
    .update({ kid_mode: on, is_minor: on })
    .eq('id', s.user.id);
  if (error) throw error;
  if (on) await setConsent('analytics', false);
  usePrefs.getState().set({ kidMode: on });
}

/** Guest → permanent account, same user id and data: Supabase sends a confirmation link. */
export async function saveProgressWithEmail(email: string): Promise<void> {
  await ensureSession();
  const { error } = await supabase.auth.updateUser({ email: email.trim() });
  if (error) throw error;
}

async function authed(path: string, init: RequestInit = {}): Promise<Response> {
  const s = await ensureSession();
  return fetch(`${env.apiUrl}${path}`, {
    ...init,
    headers: { ...(init.headers ?? {}), Authorization: `Bearer ${s.access_token}` },
  });
}

/** Download everything we hold about you as JSON (§5.4). */
export async function exportMyData(): Promise<void> {
  const r = await authed('/v1/me/export');
  if (!r.ok) throw new Error(`export failed: ${r.status}`);
  const text = await r.text();
  if (Platform.OS === 'web') {
    const url = URL.createObjectURL(new Blob([text], { type: 'application/json' }));
    const a = document.createElement('a');
    a.href = url;
    a.download = 'tadabbur-export.json';
    a.click();
    return;
  }
  const file = new File(Paths.cache, 'tadabbur-export.json');
  file.write(text);
  if (await Sharing.isAvailableAsync())
    await Sharing.shareAsync(file.uri, { mimeType: 'application/json' });
}

/** Permanently delete the account, data and files, then reset this device (§5.4). */
export async function deleteMyAccount(): Promise<void> {
  const r = await authed('/v1/me', { method: 'DELETE' });
  if (r.status !== 204) throw new Error(`delete failed: ${r.status}`);
  await resetSession();
  for (const k of await kv.keys()) if (k.startsWith('pack:')) await kv.remove(k);
  usePrefs.getState().set({ ...DEFAULT_PREFS });
}

/**
 * Email sign-in with a one-time 6-digit code (no password to remember or leak). Creates the
 * account on first use. The Supabase "Magic Link" email template must show {{ .Token }}
 * (docs/RELEASE.md). A guest who already has progress should use saveProgressWithEmail instead.
 */
export async function sendEmailCode(email: string): Promise<void> {
  const { error } = await supabase.auth.signInWithOtp({
    email: email.trim(),
    options: { shouldCreateUser: true },
  });
  if (error) throw error;
}

export async function verifyEmailCode(email: string, code: string): Promise<void> {
  const { error } = await supabase.auth.verifyOtp({
    email: email.trim(),
    token: code.trim(),
    type: 'email',
  });
  if (error) throw error;
}
