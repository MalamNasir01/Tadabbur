import { Platform, Pressable, StyleSheet } from 'react-native';

import { radii, spacing, touchTarget, useTheme } from '@/theme';

import { Txt } from './Txt';

export function Chip({
  label,
  selected,
  onPress,
}: {
  label: string;
  selected?: boolean;
  onPress?: () => void;
}) {
  const c = useTheme();
  return (
    <Pressable
      accessibilityRole={onPress ? 'radio' : 'text'}
      accessibilityState={{ selected: !!selected }}
      accessibilityLabel={label}
      onPress={onPress}
      hitSlop={6}
      style={[
        styles.base,
        {
          backgroundColor: selected ? c.container : c.background,
          borderColor: selected ? c.secondary : c.border,
        },
      ]}
    >
      <Txt variant="label" color={selected ? c.onContainer : c.text}>
        {selected ? '✓ ' : ''}
        {label}
      </Txt>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  base: {
    minHeight: Platform.OS === 'ios' ? touchTarget.ios - 8 : touchTarget.android - 8,
    paddingHorizontal: spacing.lg,
    borderRadius: radii.pill,
    borderWidth: 1.5,
    justifyContent: 'center',
  },
});
