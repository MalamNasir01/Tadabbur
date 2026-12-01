import { useTranslation } from 'react-i18next';
import { StyleSheet, Text, View } from 'react-native';

import { env } from '@/config/env';
import { spacing, useTheme } from '@/theme';

/** Shown on every screen while content comes from mocks (CLAUDE.md §5.5). */
export function SampleBanner() {
  const { t } = useTranslation();
  const c = useTheme();
  if (!env.mockMode) return null;
  return (
    <View
      accessibilityRole="alert"
      style={[styles.banner, { backgroundColor: c.container, borderColor: c.secondary }]}
    >
      <Text style={[styles.text, { color: c.onContainer }]}>{t('sample')}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  banner: { borderWidth: 1, borderRadius: 8, padding: spacing.sm, margin: spacing.lg },
  text: { fontSize: 13, fontWeight: '600', textAlign: 'center' },
});
