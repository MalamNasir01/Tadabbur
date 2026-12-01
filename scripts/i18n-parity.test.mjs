import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

const load = (l) =>
  JSON.parse(readFileSync(new URL(`../apps/mobile/src/i18n/${l}.json`, import.meta.url), 'utf8'));
const keys = (o, p = '') =>
  Object.entries(o).flatMap(([k, v]) =>
    v && typeof v === 'object' ? keys(v, `${p}${k}.`) : [`${p}${k}`],
  );

describe('UI strings', () => {
  const en = load('en');
  const ha = load('ha');
  it('Hausa has exactly the same keys as English', () => {
    expect(keys(ha).sort()).toEqual(keys(en).sort());
  });
  it('the sample label and attribution are never empty', () => {
    for (const l of [en, ha]) {
      expect(l.sample.length).toBeGreaterThan(5);
      expect(l.attribution).toContain('Quran Foundation');
    }
  });
});
