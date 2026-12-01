import { useEffect } from 'react';
import { AccessibilityInfo, StyleSheet, View } from 'react-native';
import { create } from 'zustand';

import { radii, spacing, useTheme } from '@/theme';

import { Txt } from './Txt';

const useToastStore = create<{
  message: string | null;
  show: (m: string) => void;
  clear: () => void;
}>((set) => ({
  message: null,
  show: (message) => set({ message }),
  clear: () => set({ message: null }),
}));

export const toast = (message: string) => {
  useToastStore.getState().show(message);
  AccessibilityInfo.announceForAccessibility(message);
};

/** Mounted once at the root. Messages also go to the screen reader. */
export function ToastHost() {
  const c = useTheme();
  const { message, clear } = useToastStore();
  useEffect(() => {
    if (!message) return;
    const t = setTimeout(clear, 2600);
    return () => clearTimeout(t);
  }, [message, clear]);
  if (!message) return null;
  return (
    <View pointerEvents="none" style={styles.wrap}>
      <View accessibilityLiveRegion="polite" style={[styles.toast, { backgroundColor: c.text }]}>
        <Txt variant="label" color={c.background}>
          {message}
        </Txt>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { position: 'absolute', left: 0, right: 0, bottom: 110, alignItems: 'center' },
  toast: { borderRadius: radii.pill, paddingHorizontal: spacing.xl, paddingVertical: spacing.md },
});
