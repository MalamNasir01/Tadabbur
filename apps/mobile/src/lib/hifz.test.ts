import { describe, expect, it } from 'vitest';

import { sections } from './hifz';

describe('hifz sections', () => {
  it('keeps short surahs whole', () => {
    expect(sections(7)).toEqual([[1, 7]]);
    expect(sections(15)).toEqual([[1, 15]]);
  });
  it('splits long surahs into tens, joining a tiny last part', () => {
    expect(sections(20)).toEqual([
      [1, 10],
      [11, 20],
    ]);
    expect(sections(22)).toEqual([
      [1, 10],
      [11, 22],
    ]);
    expect(sections(286).at(-1)).toEqual([281, 286]);
    expect(sections(286).every(([a, b]) => b - a + 1 <= 13)).toBe(true);
  });
});
