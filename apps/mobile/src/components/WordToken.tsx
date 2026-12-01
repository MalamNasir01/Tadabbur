import { Pressable, StyleSheet, View } from 'react-native';

import { radii, spacing, typography, useTheme } from '@/theme';

import { QuranText } from './QuranText';
import { Txt } from './Txt';

export type WordStatus =
  'idle' | 'correct' | 'wrong' | 'skipped' | 'extra' | 'tashkeel' | 'tajweed';

const MARK: Record<Exclude<WordStatus, 'idle' | 'correct'>, { icon: string; label: string }> = {
  wrong: { icon: '✕', label: 'wrong word' },
  skipped: { icon: '…', label: 'skipped' },
  extra: { icon: '+', label: 'extra word' },
  tashkeel: { icon: '◌', label: 'vowel mark' },
  tajweed: { icon: '≈', label: 'tajweed' },
};

/**
 * One Quran word with its gloss. Feedback states always pair colour with an icon AND a line
 * style (wavy / dashed / strikethrough / dotted / double), never colour alone (§12.3).
 */
export function WordToken({
  text,
  gloss,
  status = 'idle',
  selected,
  onPress,
}: {
  text: string;
  gloss?: string | null;
  status?: WordStatus;
  selected?: boolean;
  onPress?: () => void;
}) {
  const c = useTheme();
  const fb = c.feedback;
  const color =
    status === 'wrong'
      ? fb.wrong
      : status === 'skipped'
        ? fb.skipped
        : status === 'extra'
          ? fb.extra
          : status === 'tashkeel'
            ? fb.tashkeel
            : status === 'tajweed'
              ? fb.tajweed
              : c.text;
  const line =
    status === 'wrong'
      ? { textDecorationLine: 'underline' as const, textDecorationStyle: 'solid' as const }
      : status === 'extra'
        ? { textDecorationLine: 'line-through' as const }
        : status === 'tashkeel'
          ? { textDecorationLine: 'underline' as const, textDecorationStyle: 'dotted' as const }
          : status === 'tajweed'
            ? { textDecorationLine: 'underline' as const, textDecorationStyle: 'double' as const }
            : null;
  const mark = status !== 'idle' && status !== 'correct' ? MARK[status] : null;
  return (
    <Pressable
      accessibilityRole={onPress ? 'button' : 'text'}
      accessibilityLabel={`${gloss ?? ''}${mark ? `, ${mark.label}` : ''}`}
      onPress={onPress}
      style={[
        styles.base,
        {
          backgroundColor: selected ? c.container : 'transparent',
          borderColor: status === 'skipped' ? fb.skipped : selected ? c.secondary : 'transparent',
          borderStyle: status === 'skipped' ? 'dashed' : 'solid',
        },
      ]}
    >
      <View style={styles.row}>
        {mark ? (
          <Txt variant="caption" color={color}>
            {mark.icon}
          </Txt>
        ) : null}
        <QuranText size={typography.quran.minSize} style={[{ color }, line]}>
          {text}
        </QuranText>
      </View>
      {gloss ? (
        <Txt variant="caption" muted style={styles.gloss}>
          {gloss}
        </Txt>
      ) : null}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  base: {
    alignItems: 'center',
    borderRadius: radii.md,
    borderWidth: 1.5,
    paddingHorizontal: spacing.sm,
    paddingVertical: spacing.xs,
    minWidth: 48,
    minHeight: 48,
  },
  // The Quran font's marks below the line (kasra, etc.) reach past its line box: leave room so
  // they never collide with the English gloss underneath.
  row: { flexDirection: 'row', alignItems: 'center', gap: 2, paddingBottom: spacing.md },
  gloss: { textAlign: 'center', maxWidth: 110, marginTop: spacing.xs },
});
