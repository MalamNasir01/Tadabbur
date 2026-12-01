import { describe, expect, it } from 'vitest';
import vectors from '../test-vectors/normalise.json';
import { normalise, tokenise } from './index';

describe('shared normalisation vectors', () => {
  for (const c of vectors.cases) {
    it(c.name, () => {
      expect(normalise(c.input, { stripTashkeel: c.strip_tashkeel })).toBe(c.expected);
    });
  }
  it('tokenise empty', () => {
    expect(tokenise('   ')).toEqual([]);
  });
});
