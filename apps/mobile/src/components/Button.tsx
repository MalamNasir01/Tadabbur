import { ActivityIndicator, Platform, Pressable, StyleSheet, View } from 'react-native';

import { radii, spacing, touchTarget, useTheme } from '@/theme';

import { Txt } from './Txt';

type Kind = 'primary' | 'secondary' | 'ghost';

export function Button({
  label,
  onPress,
  kind = 'primary',
  disabled,
  loading,
  icon,
  accessibilityHint,
  testID,
}: {
  label: string;
  onPress?: () => void;
  kind?: Kind;
  disabled?: boolean;
  loading?: boolean;
  icon?: React.ReactNode;
  accessibilityHint?: string;
  testID?: string;
}) {
  const c = useTheme();
  const bg = kind === 'primary' ? c.primary : kind === 'secondary' ? c.container : 'transparent';
  const fg = kind === 'primary' ? c.onPrimary : kind === 'secondary' ? c.onContainer : c.primary;
  return (
    <Pressable
      testID={testID}
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityHint={accessibilityHint}
      accessibilityState={{ disabled: !!disabled, busy: !!loading }}
      disabled={disabled || loading}
      onPress={onPress}
      android_ripple={{ color: c.border }}
      style={({ pressed }) => [
        styles.base,
        {
          backgroundColor: bg,
          borderColor: kind === 'ghost' ? 'transparent' : bg,
          opacity: disabled ? 0.45 : pressed && Platform.OS === 'ios' ? 0.7 : 1,
        },
      ]}
    >
      {loading ? (
        <ActivityIndicator color={fg} />
      ) : (
        <View style={styles.row}>
          {icon}
          <Txt variant="label" color={fg}>
            {label}
          </Txt>
        </View>
      )}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  base: {
    minHeight: Platform.OS === 'ios' ? touchTarget.ios + 6 : touchTarget.android + 4,
    paddingHorizontal: spacing.xl,
    borderRadius: Platform.OS === 'ios' ? radii.md : radii.pill,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  row: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
});
