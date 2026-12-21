import { Redirect } from 'expo-router';
import { NativeTabs } from 'expo-router/native-tabs';
import { useTranslation } from 'react-i18next';
import { View } from 'react-native';

import { AssistantButton } from '@/components/AssistantButton';

import { usePrefs } from '@/store/prefs';
import { useTheme } from '@/theme';

// Native tabs: iOS tab bar and Material 3 navigation bar on Android (CLAUDE.md §12.2).
export default function TabsLayout() {
  const { t } = useTranslation();
  const c = useTheme();
  const onboarded = usePrefs((s) => s.onboarded);
  if (!onboarded) return <Redirect href="/onboarding" />;
  return (
    <View style={{ flex: 1 }}>
      <NativeTabs
        tintColor={c.primary}
        backgroundColor={c.background}
        // The pill behind the selected tab (Android and web): light, so the green label reads.
        indicatorColor={c.container}
      >
        <NativeTabs.Trigger name="index">
          <NativeTabs.Trigger.Label>{t('tabs.today')}</NativeTabs.Trigger.Label>
          <NativeTabs.Trigger.Icon sf="sun.max" md="today" />
        </NativeTabs.Trigger>
        <NativeTabs.Trigger name="quran">
          <NativeTabs.Trigger.Label>{t('tabs.quran')}</NativeTabs.Trigger.Label>
          <NativeTabs.Trigger.Icon sf="book" md="menu_book" />
        </NativeTabs.Trigger>
        <NativeTabs.Trigger name="hifz">
          <NativeTabs.Trigger.Label>{t('tabs.hifz')}</NativeTabs.Trigger.Label>
          <NativeTabs.Trigger.Icon sf="mic" md="mic" />
        </NativeTabs.Trigger>
        <NativeTabs.Trigger name="journal">
          <NativeTabs.Trigger.Label>{t('tabs.journal')}</NativeTabs.Trigger.Label>
          <NativeTabs.Trigger.Icon sf="checklist" md="checklist" />
        </NativeTabs.Trigger>
        <NativeTabs.Trigger name="circles">
          <NativeTabs.Trigger.Label>{t('tabs.circles')}</NativeTabs.Trigger.Label>
          <NativeTabs.Trigger.Icon sf="person.3" md="groups" />
        </NativeTabs.Trigger>
      </NativeTabs>
      <AssistantButton />
    </View>
  );
}
