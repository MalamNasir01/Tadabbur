import type { Ayah } from '@tadabbur/shared-types';
import { memo, useMemo, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { arabicNumber, page as layoutOf, type Segment } from '@/lib/mushaf';
import { spacing, typography, useTheme } from '@/theme';

import { QuranLine } from './QuranLine';

export type MushafMode = 'read' | 'hide';

interface Props {
  pageNo: number;
  width: number;
  height: number;
  ayahs: Ayah[] | undefined;
  bismillah: string | null;
  surahNames: Map<number, string>;
  mode: MushafMode;
  revealed: Set<string>; // "s:a:pos"
  mistakes: Set<string>; // "s:a:pos"
  onWord: (verseKey: string, position: number) => void;
}

const LINES = 15;
const GAP = 6; // between words before justifying

/**
 * One mushaf page: header (surah · juz · hizb), 15 justified lines, page number. Words are the
 * stored Uthmani text, untouched (§5.2); the layout only decides which line each word sits on.
 */
export const MushafPage = memo(function MushafPage({
  pageNo,
  width,
  height,
  ayahs,
  bismillah,
  surahNames,
  mode,
  revealed,
  mistakes,
  onWord,
}: Props) {
  const c = useTheme();
  const { t } = useTranslation();
  const layout = layoutOf(pageNo);
  const [measured, setMeasured] = useState<Map<number, number>>(() => new Map());
  const words = useMemo(() => {
    const m = new Map<string, string>();
    for (const a of ayahs ?? [])
      for (const w of a.words ?? []) m.set(`${a.verse_key}:${w.position}`, w.text_uthmani);
    return m;
  }, [ayahs]);
  if (!layout) return null;

  const pad = spacing.md;
  const inner = width - pad * 2;
  const headerH = 36;
  const footerH = 28;
  const short = layout.l.length < LINES; // pages 1–2: a few centred lines, like the printed mushaf
  const lineH = Math.floor(((height - headerH - footerH - pad) / LINES) * (short ? 1.5 : 1));
  const fontSize = Math.max(14, Math.min(lineH * 0.6, inner / (short ? 13 : 15)));
  const wordLines = layout.l.filter((l) => typeof l !== 'string').length;
  // One text size for the whole page (as in print): the widest line decides the scale.
  const pageScale =
    measured.size === wordLines && wordLines > 0
      ? Math.min(1, ...[...measured.values()].map((w) => inner / w))
      : null;

  return (
    <View style={{ width, height, paddingHorizontal: pad }}>
      <View style={[styles.header, { height: headerH, borderBottomColor: c.brandAccent }]}>
        <Text style={[styles.headText, { color: c.textMuted }]}>
          {t('mushaf.juzHizb', { juz: layout.j, hizb: layout.h })}
        </Text>
        <Text style={[styles.surahName, { color: c.text }]}>{surahNames.get(layout.s) ?? ''}</Text>
      </View>
      <View style={[styles.body, short && styles.bodyShort]}>
        {layout.l.map((line, i) => {
          if (line === '') return <View key={i} style={{ height: lineH }} />;
          if (typeof line === 'string' && line.startsWith('H')) {
            const s = Number(line.slice(1));
            return (
              <View
                key={i}
                accessible
                accessibilityRole="header"
                accessibilityLabel={surahNames.get(s) ?? ''}
                style={[
                  styles.banner,
                  { height: lineH - 6, borderColor: c.brandAccent, backgroundColor: c.container },
                ]}
              >
                <QuranLine
                  height={lineH - 10}
                  fontSize={fontSize * 0.85}
                  style={{ color: c.onContainer }}
                >
                  {`سُورَةُ ${surahNames.get(s) ?? ''}`}
                </QuranLine>
              </View>
            );
          }
          if (line === 'B') {
            return (
              <View key={i} style={[styles.center, { height: lineH }]}>
                <QuranLine height={lineH} fontSize={fontSize} style={{ color: c.text }}>
                  {bismillah ?? ''}
                </QuranLine>
              </View>
            );
          }
          return (
            <MushafLine
              // Re-measure when the size changes or the words arrive.
              key={`${i}-${inner}-${fontSize}-${words.size > 0}`}
              segments={line as Segment[]}
              words={words}
              width={inner}
              height={lineH}
              fontSize={fontSize}
              centred={short}
              pageScale={pageScale}
              onMeasured={(w) => setMeasured((m) => (m.get(i) === w ? m : new Map(m).set(i, w)))}
              mode={mode}
              revealed={revealed}
              mistakes={mistakes}
              onWord={onWord}
            />
          );
        })}
      </View>
      <View style={[styles.footer, { height: footerH }]}>
        <Text style={[styles.pageNo, { color: c.textMuted }]}>{arabicNumber(pageNo)}</Text>
      </View>
    </View>
  );
});

interface LineProps {
  segments: Segment[];
  words: Map<string, string>;
  width: number;
  height: number;
  fontSize: number;
  centred: boolean;
  pageScale: number | null;
  onMeasured: (naturalWidth: number) => void;
  mode: MushafMode;
  revealed: Set<string>;
  mistakes: Set<string>;
  onWord: (verseKey: string, position: number) => void;
}

/**
 * Words spread from edge to edge (justified), right to left. A line whose words are wider than
 * the page is scaled down to fit: never wrapped, never cut (§5.2).
 */
function MushafLine({
  segments,
  words,
  width,
  height,
  fontSize,
  centred,
  pageScale,
  onMeasured,
  mode,
  revealed,
  mistakes,
  onWord,
}: LineProps) {
  const c = useTheme();
  const { t } = useTranslation();
  // Natural width = the sum of each word's own width (measured one by one: a row's own width
  // can be squeezed to its parent's on some platforms, which would hide an overflow).
  const [natural, setNatural] = useState<number | null>(null);
  const sizes = useRef<number[]>([]);
  const items: { key: string; node: React.ReactNode }[] = [];
  for (const [s, a, from, to, end] of segments) {
    const key = `${s}:${a}`;
    for (let p = from; p <= to; p++) {
      const id = `${key}:${p}`;
      const text = words.get(id);
      const hidden = mode === 'hide' && p !== 1 && !revealed.has(id);
      const wrong = mistakes.has(id);
      items.push({
        key: id,
        node: (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={hidden ? t('mushaf.hiddenWord') : (text ?? '')}
            accessibilityLanguage={hidden ? undefined : 'ar'}
            onPress={() => onWord(key, p)}
            style={hidden && [styles.hidden, { backgroundColor: c.container }]}
          >
            <QuranLine
              height={height}
              fontSize={fontSize}
              style={[
                { color: hidden ? 'transparent' : wrong ? c.feedback.wrong : c.text },
                wrong && !hidden && styles.wrong,
              ]}
            >
              {text ?? ' '}
            </QuranLine>
          </Pressable>
        ),
      });
    }
    if (end) items.push({ key: `${key}:end`, node: <EndMarker n={a} size={fontSize * 1.05} /> });
  }
  const k = pageScale ?? 1;
  return (
    <View style={[styles.lineBox, { height, width }]}>
      <View
        style={[
          styles.line,
          pageScale === null || centred
            ? { gap: GAP }
            : { width: width / k, justifyContent: 'space-between' }, // justified edge to edge
          pageScale !== null && k < 1 && { transform: [{ scale: k }] },
          pageScale === null && { opacity: 0 }, // measure every line first (no jump)
        ]}
      >
        {items.map((it, i) => (
          <View
            key={it.key}
            style={styles.item}
            onLayout={
              natural === null
                ? (e) => {
                    sizes.current[i] = e.nativeEvent.layout.width;
                    const got = sizes.current.filter((x) => x > 0).length;
                    if (got === items.length) {
                      const w = sizes.current.reduce((x, y) => x + y, 0) + GAP * (items.length - 1);
                      setNatural(w);
                      onMeasured(w);
                    }
                  }
                : undefined
            }
          >
            {it.node}
          </View>
        ))}
      </View>
    </View>
  );
}

/** The ayah number in a round frame, as printed at the end of each ayah. */
function EndMarker({ n, size }: { n: number; size: number }) {
  const c = useTheme();
  return (
    <View
      accessibilityLabel={`${n}`}
      style={[
        styles.marker,
        { width: size, height: size, borderRadius: size / 2, borderColor: c.brandAccent },
      ]}
    >
      <Text
        allowFontScaling={false}
        style={{
          fontFamily: typography.family.arabicUi,
          fontSize: size * 0.42,
          lineHeight: size * 0.8,
          color: c.text,
        }}
      >
        {arabicNumber(n)}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  headText: { fontFamily: typography.family.latin, fontSize: 12 },
  surahName: { fontFamily: typography.family.arabicUi, fontSize: 18, writingDirection: 'rtl' },
  body: { flex: 1, justifyContent: 'center' },
  bodyShort: { justifyContent: 'center', alignItems: 'center' },
  center: { alignItems: 'center', justifyContent: 'center' },
  banner: {
    marginVertical: 3,
    alignSelf: 'stretch',
    borderWidth: 1.5,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
  },
  hidden: { borderRadius: 6 },
  wrong: { textDecorationLine: 'underline' },
  lineBox: { alignItems: 'center', justifyContent: 'center', overflow: 'visible' },
  line: { flexDirection: 'row-reverse', alignItems: 'center' },
  item: { flexShrink: 0 },
  marker: { borderWidth: 1.2, alignItems: 'center', justifyContent: 'center', marginHorizontal: 2 },
  footer: { alignItems: 'center', justifyContent: 'center' },
  pageNo: { fontFamily: typography.family.arabicUi, fontSize: 16 },
});
