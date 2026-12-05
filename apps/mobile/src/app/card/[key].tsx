import { useLocalSearchParams } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { ScrollView, StyleSheet } from 'react-native';

import { useAyah, useCard } from '@/api/hooks';
import { AyahLoader } from '@/components/AyahLoader';
import { EmptyState } from '@/components/EmptyState';
import { KeyboardAware, useScrollToFocusedInput } from '@/components/KeyboardAware';
import { TadabburCard } from '@/components/TadabburCard';
import { usePrefs } from '@/store/prefs';
import { spacing, useTheme } from '@/theme';

/** Card sheet: native iOS form sheet with detents / Android bottom sheet (§12.2). */
export default function CardSheet() {
  const { t } = useTranslation();
  const c = useTheme();
  const { key } = useLocalSearchParams<{ key: string }>();
  const locale = usePrefs((s) => s.locale);
  const ayah = useAyah(key);
  // Hausa reflections need a Hausa reviewer first (§5.2); until then cards are English.
  const card = useCard(key, locale === 'ha' ? 'en' : 'en');
  const keyboard = useScrollToFocusedInput();
  return (
    <KeyboardAware style={{ backgroundColor: c.background }}>
      <ScrollView
        {...keyboard}
        style={{ backgroundColor: c.background }}
        contentContainerStyle={styles.body}
        // Lets the sheet and this list share vertical swipes on Android (scroll up works again).
        nestedScrollEnabled
        keyboardShouldPersistTaps="handled"
        keyboardDismissMode="interactive"
        // The "Ask about this ayah" and "Report an issue" boxes stay above the keyboard.
        automaticallyAdjustKeyboardInsets
      >
        {ayah.isLoading ? <AyahLoader /> : null}
        {ayah.isError ? <EmptyState title={t('card.notAvailable')} /> : null}
        {ayah.data ? (
          <TadabburCard ayah={ayah.data} card={card.isLoading ? undefined : (card.data ?? null)} />
        ) : null}
      </ScrollView>
    </KeyboardAware>
  );
}

const styles = StyleSheet.create({
  body: { padding: spacing.xl, paddingTop: spacing.xxl, paddingBottom: spacing.xxxl },
});
