import { router } from 'expo-router';
import BookOpen from 'lucide-react-native/icons/book-open';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { Txt } from '@/components/Txt';
import { arabicNumber, pageOfJuz } from '@/lib/mushaf';
import { usePrefs } from '@/store/prefs';
import { radii, spacing, typography, useTheme } from '@/theme';

const PER_SHELF = 6;
const JUZ = Array.from({ length: 30 }, (_, i) => i + 1);

/**
 * A bookshelf of the 30 ajza'. Tap a volume to open the mushaf at its first page; "Continue"
 * opens the last page you read.
 */
export function MushafShelf() {
  const { t } = useTranslation();
  const c = useTheme();
  const last = usePrefs((s) => s.lastMushafPage);
  const [w, setW] = useState(0);
  const gap = spacing.sm;
  const bookW = w ? (w - gap * (PER_SHELF - 1) - spacing.md * 2) / PER_SHELF : 0;
  const spines = [c.primary, c.secondary, c.onContainer];
  const open = (page: number) =>
    router.push({ pathname: '/mushaf/[page]', params: { page: String(page) } });

  const shelves: number[][] = [];
  for (let i = 0; i < JUZ.length; i += PER_SHELF) shelves.push(JUZ.slice(i, i + PER_SHELF));

  return (
    <View style={{ gap: spacing.md }}>
      <View style={styles.titleRow}>
        <Txt variant="label" color={c.accentText} style={styles.caps}>
          {t('mushaf.shelf')}
        </Txt>
        {last ? (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={t('mushaf.continue', { page: last })}
            onPress={() => open(last)}
            style={[styles.continue, { backgroundColor: c.container }]}
          >
            <BookOpen size={16} color={c.onContainer} />
            <Txt variant="caption" color={c.onContainer}>
              {t('mushaf.continue', { page: last })}
            </Txt>
          </Pressable>
        ) : null}
      </View>
      <Txt muted>{t('mushaf.shelfBody')}</Txt>
      <View
        onLayout={(e) => setW(e.nativeEvent.layout.width)}
        style={[styles.case, { backgroundColor: c.surface, borderColor: c.border }]}
      >
        {w
          ? shelves.map((row, r) => (
              <View key={r}>
                <View style={[styles.row, { gap }]}>
                  {row.map((j) => (
                    <Pressable
                      key={j}
                      accessibilityRole="button"
                      accessibilityLabel={t('mushaf.juz', { n: j })}
                      onPress={() => open(pageOfJuz(j))}
                      style={({ pressed }) => [
                        styles.book,
                        {
                          width: bookW,
                          height: bookW * 1.45,
                          backgroundColor: spines[j % spines.length],
                          transform: [{ translateY: pressed ? -6 : 0 }],
                        },
                      ]}
                    >
                      <View style={[styles.band, { backgroundColor: c.brandAccent }]} />
                      <Text
                        maxFontSizeMultiplier={1.2}
                        style={[styles.juzAr, { color: c.onPrimary, fontSize: bookW * 0.36 }]}
                      >
                        {arabicNumber(j)}
                      </Text>
                      <Text
                        maxFontSizeMultiplier={1.2}
                        style={[styles.juzEn, { color: c.onPrimary }]}
                      >
                        {t('mushaf.juzShort', { n: j })}
                      </Text>
                      <View style={[styles.band, { backgroundColor: c.brandAccent }]} />
                    </Pressable>
                  ))}
                </View>
                <View style={[styles.plank, { backgroundColor: c.brandAccent }]} />
              </View>
            ))
          : null}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  titleRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  caps: { textTransform: 'uppercase', letterSpacing: 1.2 },
  continue: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    minHeight: 44,
    paddingHorizontal: spacing.md,
    borderRadius: radii.pill,
  },
  case: {
    borderWidth: 1,
    borderRadius: radii.lg,
    paddingHorizontal: spacing.md,
    paddingTop: spacing.md,
    gap: spacing.md,
  },
  row: { flexDirection: 'row-reverse', alignItems: 'flex-end' },
  book: {
    borderTopLeftRadius: 4,
    borderTopRightRadius: 4,
    borderBottomLeftRadius: 2,
    borderBottomRightRadius: 2,
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: 6,
  },
  band: { height: 3, alignSelf: 'stretch', marginHorizontal: 4, borderRadius: 2, opacity: 0.9 },
  juzAr: { fontFamily: typography.family.quran },
  juzEn: { fontFamily: typography.family.latinSemiBold, fontSize: 10, letterSpacing: 0.5 },
  plank: { height: 6, borderRadius: 3, marginTop: 2, opacity: 0.55 },
});
