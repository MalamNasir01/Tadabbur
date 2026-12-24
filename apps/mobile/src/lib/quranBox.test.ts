import { typography } from '@tadabbur/design-tokens';
import { describe, expect, it } from 'vitest';

import { around, quranBox, quranPadding, SAFE_RATIO } from './quranBox';

const { inkAbove, inkBelow, lineHeightRatio } = typography.quran;

describe('Quran text is never cut off (§5.2)', () => {
  it('a mushaf line box holds the highest and lowest marks', () => {
    const { above, below } = around(SAFE_RATIO);
    expect(above).toBeGreaterThanOrEqual(inkAbove);
    expect(below).toBeGreaterThanOrEqual(inkBelow);
    expect(quranBox(22).height).toBeGreaterThanOrEqual(22 * (inkAbove + inkBelow));
  });

  it('paragraphs are padded enough at both ends, at every font size', () => {
    const { above, below } = around(lineHeightRatio);
    for (const size of [22, 28, 48]) {
      const pad = quranPadding(size, lineHeightRatio);
      expect(above * size + pad.top).toBeGreaterThanOrEqual(inkAbove * size);
      expect(below * size + pad.bottom).toBeGreaterThanOrEqual(inkBelow * size);
    }
  });
});
