import { useTranslation } from 'react-i18next';
import { StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { spacing, typography, useTheme } from '@/theme';

import { SampleBanner } from './SampleBanner';

export function PlaceholderScreen({ titleKey }: { titleKey: string }) {
  const { t } = useTranslation();
  const c = useTheme();
  return (
    <SafeAreaView style={[styles.root, { backgroundColor: c.background }]}>
      <SampleBanner />
      <View style={styles.body}>
        <Text accessibilityRole="header" style={[styles.title, { color: c.text }]}>
          {t(titleKey)}
        </Text>
        <Text style={{ color: c.textMuted, fontSize: typography.scale.body }}>
          {t('comingSoon')}
        </Text>
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  body: { padding: spacing.lg, gap: spacing.sm },
  title: { fontSize: typography.scale.headline, fontWeight: '700' },
});
