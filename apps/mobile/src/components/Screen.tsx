import { Platform, ScrollView, StyleSheet, View, type ScrollViewProps } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { spacing, useTheme } from '@/theme';

import { SampleBanner } from './SampleBanner';

/** Scrollable page with edge-to-edge safe areas (§12.2). */
export function Screen({
  children,
  scroll = true,
  edges = ['top'],
  ...rest
}: ScrollViewProps & { scroll?: boolean; edges?: ('top' | 'bottom')[] }) {
  const c = useTheme();
  const body = scroll ? (
    <ScrollView
      contentContainerStyle={styles.content}
      contentInsetAdjustmentBehavior="automatic"
      nestedScrollEnabled
      keyboardShouldPersistTaps="handled"
      keyboardDismissMode="on-drag"
      {...rest}
    >
      <SampleBanner />
      {children}
    </ScrollView>
  ) : (
    <View style={[styles.content, { flex: 1 }]}>
      <SampleBanner />
      {children}
    </View>
  );
  return (
    <SafeAreaView edges={edges} style={[styles.root, { backgroundColor: c.background }]}>
      {body}
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  content: {
    padding: spacing.lg,
    gap: spacing.lg,
    paddingBottom: spacing.xxxl * 2,
    // Web preview only: the web tab bar floats over the top of the page.
    paddingTop: Platform.OS === 'web' ? 72 : spacing.lg,
  },
});
