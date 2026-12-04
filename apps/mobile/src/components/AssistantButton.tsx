import { router } from 'expo-router';
import Sparkles from 'lucide-react-native/icons/sparkles';
import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Keyboard, Platform, Pressable, StyleSheet } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { spacing, useTheme } from '@/theme';

// Height of the native tab bar above the bottom inset (iOS tab bar / Material 3 navigation bar).
const TAB_BAR = Platform.OS === 'ios' ? 49 : 80;

/** The round "Ask" button at the bottom right of the main tabs: opens the Quran assistant.
 *  Hidden while the keyboard is open so it never covers what someone is typing. */
export function AssistantButton() {
  const { t } = useTranslation();
  const c = useTheme();
  const insets = useSafeAreaInsets();
  const [keyboard, setKeyboard] = useState(false);
  useEffect(() => {
    const show = Keyboard.addListener('keyboardDidShow', () => setKeyboard(true));
    const hide = Keyboard.addListener('keyboardDidHide', () => setKeyboard(false));
    return () => {
      show.remove();
      hide.remove();
    };
  }, []);
  if (keyboard || Platform.OS === 'web') return null;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={t('assistant.open')}
      onPress={() => router.push('/assistant')}
      hitSlop={6}
      style={({ pressed }) => [
        styles.fab,
        {
          bottom: insets.bottom + TAB_BAR + spacing.md,
          backgroundColor: c.primary,
          borderColor: c.brandAccent,
          transform: [{ scale: pressed ? 0.94 : 1 }],
        },
      ]}
    >
      <Sparkles size={26} color={c.onPrimary} />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  fab: {
    position: 'absolute',
    right: spacing.lg,
    width: 60,
    height: 60,
    borderRadius: 30,
    borderWidth: 2,
    alignItems: 'center',
    justifyContent: 'center',
    elevation: 6,
    shadowColor: '#000',
    shadowOpacity: 0.2,
    shadowRadius: 8,
    shadowOffset: { width: 0, height: 4 },
  },
});
