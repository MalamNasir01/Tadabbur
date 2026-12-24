import { StyleSheet, Text, View, type TextStyle } from 'react-native';

import { quranBox } from '@/lib/quranBox';
import { typography } from '@/theme';

/**
 * One line (or one word) of Quran text inside a row of fixed height. Lines in a mushaf sit closer
 * together than the font's marks reach, and a phone cuts off anything outside the text's own box.
 * So the box is made tall enough for every mark and overlaps its neighbours' empty space instead
 * (§5.2). Not affected by the system font size: the page always fits the screen.
 */
export function QuranLine({
  children,
  height,
  fontSize,
  style,
}: {
  children: string;
  height: number;
  fontSize: number;
  style?: TextStyle | (TextStyle | false | undefined)[];
}) {
  const b = quranBox(fontSize);
  const side = Math.ceil(fontSize * 0.2); // room for tails that lean past the word's own width
  return (
    <View pointerEvents="none" style={{ height }}>
      <Text
        allowFontScaling={false}
        accessibilityLanguage="ar"
        style={[
          styles.text,
          {
            fontSize,
            height: b.height,
            lineHeight: b.height,
            marginTop: height / 2 - b.inkCentre,
            marginBottom: height / 2 - (b.height - b.inkCentre),
            paddingHorizontal: side,
            marginHorizontal: -side,
          },
          style,
        ]}
      >
        {children}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  text: {
    fontFamily: typography.family.quran,
    writingDirection: 'rtl',
    textAlign: 'center',
    flexShrink: 0,
  },
});
