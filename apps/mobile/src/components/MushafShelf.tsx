import { router } from 'expo-router';
import { palette } from '@tadabbur/design-tokens';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { arabicNumber, page, pageOfJuz } from '@/lib/mushaf';
import { usePrefs } from '@/store/prefs';
import { radii, spacing, typography, useTheme } from '@/theme';

const PER_SHELF = 5;
const JUZ = Array.from({ length: 30 }, (_, i) => i + 1);

/**
 * A bookshelf of the 30 ajza', bound as one matching set. Tap a volume to open the mushaf at its
 * first page. The volume you are reading is gold with a ribbon.
 */
export function MushafShelf() {
  const { t } = useTranslation();
  const c = useTheme();
  const last = usePrefs((s) => s.lastMushafPage);
  const [w, setW] = useState(0);
  const gap = spacing.sm;
  const bookW = w ? (w - gap * (PER_SHELF - 1) - spacing.md * 2) / PER_SHELF : 0;
  const reading = last ? page(last)?.j : undefined;
  const open = (page: number) =>
    router.push({ pathname: '/mushaf/[page]', params: { page: String(page) } });

  const shelves: number[][] = [];
  for (let i = 0; i < JUZ.length; i += PER_SHELF) shelves.push(JUZ.slice(i, i + PER_SHELF));

  return (
    <View
      onLayout={(e) => setW(e.nativeEvent.layout.width)}
      style={[styles.case, { backgroundColor: c.surface, borderColor: c.border }]}
    >
      {w
        ? shelves.map((row, r) => (
            <View key={r}>
              <View style={[styles.row, { gap }]}>
                {row.map((j) => {
                  const here = j === reading;
                  const ink = here ? palette.ink : c.onHero;
                  const band = here ? c.hero : c.brandAccent;
                  return (
                    <Pressable
                      key={j}
                      accessibilityRole="button"
                      accessibilityLabel={
                        here ? t('mushaf.juzReading', { n: j }) : t('mushaf.juz', { n: j })
                      }
                      onPress={() => open(pageOfJuz(j))}
                      style={({ pressed }) => [
                        styles.book,
                        {
                          width: bookW,
                          height: bookW * 1.4,
                          backgroundColor: here ? c.brandAccent : c.hero,
                          transform: [{ translateY: pressed ? -6 : 0 }],
                        },
                      ]}
                    >
                      <View style={[styles.band, { backgroundColor: band }]} />
                      <Text
                        allowFontScaling={false}
                        style={[styles.juzAr, { color: ink, fontSize: bookW * 0.42 }]}
                      >
                        {arabicNumber(j)}
                      </Text>
                      <Text allowFontScaling={false} style={[styles.juzEn, { color: ink }]}>
                        {t('mushaf.juz', { n: j })}
                      </Text>
                      <View style={[styles.band, { backgroundColor: band }]} />
                      {here ? <View style={[styles.ribbon, { backgroundColor: c.hero }]} /> : null}
                    </Pressable>
                  );
                })}
              </View>
              <View style={[styles.plank, { backgroundColor: c.decorative }]} />
            </View>
          ))
        : null}
    </View>
  );
}

const styles = StyleSheet.create({
  case: {
    borderWidth: 1,
    borderRadius: radii.xl,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.lg,
    gap: spacing.lg,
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
  juzAr: { fontFamily: typography.family.arabicUi },
  juzEn: { fontFamily: typography.family.latinSemiBold, fontSize: 11 },
  ribbon: {
    position: 'absolute',
    top: 0,
    right: 7,
    width: 7,
    height: 18,
    borderBottomLeftRadius: 3,
    borderBottomRightRadius: 3,
  },
  plank: { height: 6, borderRadius: 3, marginTop: 2, opacity: 0.7 },
});
