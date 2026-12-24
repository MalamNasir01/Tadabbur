import '@/i18n';

import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { useFonts } from 'expo-font';
import { Stack } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import { StatusBar } from 'expo-status-bar';
import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Platform } from 'react-native';
import { GestureHandlerRootView } from 'react-native-gesture-handler';

import { ToastHost } from '@/components/Toast';
import { supabase } from '@/lib/supabase';
import { usePrefs } from '@/store/prefs';
import { useTheme, useThemeName } from '@/theme';
import { fontAssets } from '@/theme/fonts';

void SplashScreen.preventAutoHideAsync();

const queryClient = new QueryClient({
  defaultOptions: { queries: { staleTime: 5 * 60_000, gcTime: 24 * 60 * 60_000 } },
});

function useHydrated(): boolean {
  const [done, setDone] = useState(usePrefs.persist.hasHydrated());
  useEffect(() => usePrefs.persist.onFinishHydration(() => setDone(true)), []);
  return done;
}

export default function RootLayout() {
  const [fontsLoaded] = useFonts(fontAssets);
  const hydrated = useHydrated();
  const { i18n } = useTranslation();
  const locale = usePrefs((s) => s.locale);
  const c = useTheme();
  const themeName = useThemeName();

  useEffect(() => {
    if (i18n.language !== locale) void i18n.changeLanguage(locale);
  }, [i18n, locale]);

  useEffect(() => {
    // The server is the source of truth for kid mode; mirror it locally for the UI.
    void supabase.auth.getSession().then(async ({ data }) => {
      if (!data.session) return;
      const { data: p } = await supabase
        .from('profiles')
        .select('kid_mode')
        .eq('id', data.session.user.id)
        .single();
      if (p) usePrefs.getState().set({ kidMode: !!p.kid_mode });
    });
  }, []);

  const ready = fontsLoaded && hydrated;
  useEffect(() => {
    if (ready) void SplashScreen.hideAsync();
  }, [ready]);
  if (!ready) return null;

  return (
    <GestureHandlerRootView style={{ flex: 1, backgroundColor: c.background }}>
      <QueryClientProvider client={queryClient}>
        <StatusBar style={themeName === 'dark' ? 'light' : 'dark'} />
        <Stack
          screenOptions={{
            headerTintColor: c.primary,
            headerStyle: { backgroundColor: c.background },
            headerTitleStyle: { fontFamily: 'Inter-SemiBold', color: c.text },
            contentStyle: { backgroundColor: c.background },
            headerBackButtonDisplayMode: 'minimal',
          }}
        >
          <Stack.Screen name="(tabs)" options={{ headerShown: false }} />
          <Stack.Screen name="onboarding" options={{ headerShown: false, gestureEnabled: false }} />
          <Stack.Screen name="surah/[number]" options={{ title: '' }} />
          <Stack.Screen
            name="card/[key]"
            options={{
              presentation: 'formSheet',
              // Android's bottom sheet took upward swipes from the card's content (scrolling back
              // up stalled or dragged the sheet), so Android opens it at full height; iOS keeps
              // the half/full detents and scrolls the content once the sheet is fully open.
              sheetAllowedDetents: Platform.OS === 'android' ? [1] : [0.6, 1],
              sheetExpandsWhenScrolledToEdge: true,
              sheetGrabberVisible: true,
              sheetCornerRadius: 24,
              headerShown: false,
            }}
          />
          <Stack.Screen
            name="book/[id]"
            options={{
              presentation: 'formSheet',
              sheetAllowedDetents: Platform.OS === 'android' ? [1] : [0.75, 1], // as for the card
              sheetExpandsWhenScrolledToEdge: true,
              sheetGrabberVisible: true,
              sheetCornerRadius: 28,
              headerShown: false,
            }}
          />
          <Stack.Screen name="assistant" options={{ presentation: 'modal', headerShown: false }} />
          <Stack.Screen name="settings" options={{ title: '' }} />
          <Stack.Screen name="recite/[range]" options={{ title: '' }} />
          <Stack.Screen name="mushaf/[page]" options={{ headerShown: false }} />
          <Stack.Screen name="report/[id]" options={{ title: '' }} />
          <Stack.Screen name="circle/[id]" options={{ title: '' }} />
          <Stack.Screen name="student/[id]" options={{ title: '' }} />
          <Stack.Screen name="dev/components" options={{ title: 'Components' }} />
        </Stack>
        <ToastHost />
      </QueryClientProvider>
    </GestureHandlerRootView>
  );
}
