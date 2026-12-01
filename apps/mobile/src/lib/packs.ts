import type { Card, Pack, SurahDetail } from '@tadabbur/shared-types';

import { env } from '@/config/env';

import { kv } from './storage';

/**
 * Offline packs (§12.6): one JSON pack per surah, stored on the device with its version hash.
 * The reader always tries the local pack first, so downloaded surahs work with no signal.
 */
const KEY = (packId: string) => `pack:${packId}`;
const INDEX = 'pack:index';

export interface PackInfo {
  packId: string;
  version: string;
  bytes: number;
  savedAt: string;
}

export async function listPacks(): Promise<PackInfo[]> {
  const raw = await kv.get(INDEX);
  return raw ? (JSON.parse(raw) as PackInfo[]) : [];
}

export async function loadPack(packId: string): Promise<Pack | null> {
  const raw = await kv.get(KEY(packId));
  return raw ? (JSON.parse(raw) as Pack) : null;
}

export async function downloadPack(packId: string, lang = 'en'): Promise<PackInfo> {
  const res = await fetch(`${env.apiUrl}/v1/packs/${packId}?lang=${lang}`);
  if (!res.ok) throw new Error(`pack ${packId}: HTTP ${res.status}`);
  const text = await res.text();
  const pack = JSON.parse(text) as Pack;
  await kv.set(KEY(packId), text);
  const info: PackInfo = {
    packId,
    version: pack.version,
    bytes: text.length,
    savedAt: new Date().toISOString(),
  };
  const others = (await listPacks()).filter((p) => p.packId !== packId);
  await kv.set(INDEX, JSON.stringify([...others, info]));
  return info;
}

export async function deletePack(packId: string): Promise<void> {
  await kv.remove(KEY(packId));
  await kv.set(INDEX, JSON.stringify((await listPacks()).filter((p) => p.packId !== packId)));
}

export function surahFromPack(pack: Pack, number: number): SurahDetail | null {
  const s = pack.surahs.find((x) => x.number === number);
  if (!s) return null;
  return { ...s, ayahs: pack.ayahs.filter((a) => a.surah === number) };
}

export function cardFromPack(pack: Pack, verseKey: string): Card | null {
  return pack.cards.find((c) => c.verse_key === verseKey) ?? null;
}
