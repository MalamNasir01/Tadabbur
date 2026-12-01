import { StyleSheet, View } from 'react-native';

import { radii, spacing, useTheme } from '@/theme';

import { Txt } from './Txt';

type Grading = 'sahih' | 'hasan' | 'daif' | 'disputed' | 'unknown';

const GRADING: Record<Grading, { icon: string; label: string }> = {
  sahih: { icon: '✓', label: 'Sahih' },
  hasan: { icon: '◐', label: 'Hasan' },
  daif: { icon: '!', label: "Da'if (weak)" },
  disputed: { icon: '⇄', label: 'Disputed' },
  unknown: { icon: '?', label: 'Grading unknown' },
};

/** Always icon + text, never colour alone (§5.2, §12.3). */
export function Badge({
  label,
  icon,
  tone = 'neutral',
}: {
  label: string;
  icon?: string;
  tone?: 'neutral' | 'sample';
}) {
  const c = useTheme();
  const bg = tone === 'sample' ? c.container : c.surface;
  return (
    <View
      accessible
      accessibilityLabel={label}
      style={[
        styles.base,
        { backgroundColor: bg, borderColor: tone === 'sample' ? c.secondary : c.border },
      ]}
    >
      <Txt variant="caption" style={styles.text}>
        {icon ? `${icon} ` : ''}
        {label}
      </Txt>
    </View>
  );
}

export function GradingBadge({ grading }: { grading: Grading }) {
  const g = GRADING[grading];
  return <Badge icon={g.icon} label={g.label} />;
}

const styles = StyleSheet.create({
  base: {
    alignSelf: 'flex-start',
    borderWidth: 1,
    borderRadius: radii.pill,
    paddingHorizontal: spacing.sm,
    paddingVertical: spacing.xxs,
  },
  text: { fontWeight: '600' },
});
