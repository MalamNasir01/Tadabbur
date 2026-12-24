import { palette } from '@tadabbur/design-tokens';
import { memo, useEffect, useState } from 'react';
import { Animated, StyleSheet, Text, View } from 'react-native';

import { springTo, useReduceMotion } from '@/lib/motion';
import { radii, spacing, typography, useTheme } from '@/theme';

import { Springy } from './Springy';

export interface Book {
  key: string;
  /** Large line on the cover: the surah's Arabic name, or the juz number. */
  title: string;
  caption: string;
  small?: string;
  label: string; // for screen readers
  reading: boolean;
}

const GAP = 10;

/**
 * One plank of the shelf. Books settle onto it with a spring; a touched book lifts out. The book
 * you are reading is gold with a ribbon (never colour alone).
 */
export const ShelfRow = memo(function ShelfRow({
  books,
  perRow,
  width,
  order,
  onOpen,
}: {
  books: Book[];
  perRow: number;
  width: number;
  order: number; // position on screen, so rows arrive one after another
  onOpen: (key: string) => void;
}) {
  const c = useTheme();
  const still = useReduceMotion();
  const [enter] = useState(() => new Animated.Value(0));
  useEffect(() => {
    const a = Animated.sequence([Animated.delay(Math.min(order, 5) * 45), springTo(enter, 1)]);
    a.start();
    return () => a.stop();
  }, [enter, order]);
  const w = Math.floor((width - GAP * (perRow - 1)) / perRow);
  const wide = perRow <= 3;
  return (
    <Animated.View
      style={{
        opacity: enter.interpolate({
          inputRange: [0, 1],
          outputRange: [0, 1],
          extrapolate: 'clamp',
        }),
        transform: still
          ? []
          : [{ translateY: enter.interpolate({ inputRange: [0, 1], outputRange: [24, 0] }) }],
      }}
    >
      <View style={styles.row}>
        {books.map((b) => {
          const ink = b.reading ? palette.ink : c.onHero;
          const band = b.reading ? c.hero : c.brandAccent;
          return (
            <Springy
              key={b.key}
              lift
              testID={`book-${b.key}`}
              accessibilityRole="button"
              accessibilityLabel={b.label}
              onPress={() => onOpen(b.key)}
              style={[
                styles.book,
                {
                  width: w,
                  height: w * (wide ? 1.22 : 1.4),
                  backgroundColor: b.reading ? c.brandAccent : c.hero,
                },
              ]}
            >
              <View style={[styles.band, { backgroundColor: band }]} />
              <Text
                allowFontScaling={false}
                numberOfLines={1}
                adjustsFontSizeToFit
                style={[styles.title, { color: ink, fontSize: wide ? w * 0.22 : w * 0.42 }]}
              >
                {b.title}
              </Text>
              <View style={styles.captions}>
                <Text
                  maxFontSizeMultiplier={1.15}
                  numberOfLines={1}
                  adjustsFontSizeToFit
                  minimumFontScale={0.8}
                  style={[styles.caption, { color: ink }]}
                >
                  {b.caption}
                </Text>
                {b.small ? (
                  <Text maxFontSizeMultiplier={1.15} style={[styles.small, { color: ink }]}>
                    {b.small}
                  </Text>
                ) : null}
              </View>
              <View style={[styles.band, { backgroundColor: band }]} />
              {b.reading ? <View style={[styles.ribbon, { backgroundColor: c.hero }]} /> : null}
            </Springy>
          );
        })}
      </View>
      <View style={[styles.plank, { backgroundColor: c.decorative }]} />
    </Animated.View>
  );
});

const styles = StyleSheet.create({
  // Right to left, like a shelf of Arabic books.
  row: { flexDirection: 'row-reverse', gap: GAP, paddingTop: spacing.md },
  book: {
    borderTopLeftRadius: radii.sm,
    borderTopRightRadius: radii.sm,
    borderBottomLeftRadius: 2,
    borderBottomRightRadius: 2,
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: 7,
  },
  band: { height: 3, alignSelf: 'stretch', marginHorizontal: 5, borderRadius: 2 },
  title: { fontFamily: typography.family.arabicUi, paddingHorizontal: 6, textAlign: 'center' },
  captions: { alignItems: 'center', alignSelf: 'stretch', paddingHorizontal: 5 },
  caption: { fontFamily: typography.family.latinSemiBold, fontSize: 12, textAlign: 'center' },
  small: { fontFamily: typography.family.latin, fontSize: 11, opacity: 0.9 },
  ribbon: {
    position: 'absolute',
    top: 0,
    right: 9,
    width: 8,
    height: 22,
    borderBottomLeftRadius: 3,
    borderBottomRightRadius: 3,
  },
  plank: { height: 6, borderRadius: 3, marginTop: 2, opacity: 0.7 },
});
