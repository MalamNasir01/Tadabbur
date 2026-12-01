// Accessibility guard (§12.3): every tappable element in the app declares a screen-reader role,
// and every text input has a label. Cheap static check; VoiceOver/TalkBack pass is manual (docs).
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

const root = new URL('../apps/mobile/src/', import.meta.url).pathname;
const files = [];
(function walk(d) {
  for (const n of readdirSync(d)) {
    const p = join(d, n);
    if (statSync(p).isDirectory()) walk(p);
    else if (p.endsWith('.tsx')) files.push(p);
  }
})(root);

function openingTags(src, tag) {
  const out = [];
  const re = new RegExp(`<${tag}\\b`, 'g');
  for (const m of src.matchAll(re)) {
    let depth = 0;
    let i = m.index;
    for (; i < src.length; i++) {
      const ch = src[i];
      if (ch === '{') depth++;
      else if (ch === '}') depth--;
      else if (ch === '>' && depth === 0) break;
    }
    out.push(src.slice(m.index, i + 1));
  }
  return out;
}

describe('accessibility', () => {
  it('every Pressable has an accessibilityRole', () => {
    const missing = [];
    for (const f of files) {
      for (const tag of openingTags(readFileSync(f, 'utf8'), 'Pressable')) {
        if (!tag.includes('accessibilityRole'))
          missing.push(`${f.replace(root, '')}: ${tag.slice(0, 60)}`);
      }
    }
    expect(missing).toEqual([]);
  });
  it('every TextInput has an accessibilityLabel', () => {
    const missing = [];
    for (const f of files) {
      for (const tag of openingTags(readFileSync(f, 'utf8'), 'TextInput')) {
        if (!tag.includes('accessibilityLabel'))
          missing.push(`${f.replace(root, '')}: ${tag.slice(0, 60)}`);
      }
    }
    expect(missing).toEqual([]);
  });
});
