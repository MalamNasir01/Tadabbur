import { router } from 'expo-router';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ScrollView, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { useAyah, useCard } from '@/api/hooks';
import { EmailSignIn } from '@/components/EmailSignIn';
import { AyahLoader } from '@/components/AyahLoader';
import { Button } from '@/components/Button';
import { Chip } from '@/components/Chip';
import { EmptyState } from '@/components/EmptyState';
import { Logo } from '@/components/Logo';
import { QuranText } from '@/components/QuranText';
import { SampleBanner } from '@/components/SampleBanner';
import { TadabburCard } from '@/components/TadabburCard';
import { Txt } from '@/components/Txt';
import { scheduleDailyReminder } from '@/lib/reminders';
import { type Goal, usePrefs, type UiLocale } from '@/store/prefs';
import { spacing, useTheme } from '@/theme';

const STEPS = ['welcome', 'demo', 'goal', 'minutes', 'language', 'reminder', 'signin'] as const;
const REMINDERS = [
  { key: 'fajr', time: '06:00' },
  { key: 'midday', time: '13:00' },
  { key: 'maghrib', time: '19:00' },
  { key: 'night', time: '21:30' },
] as const;

/** Onboarding (§12.5.1). Skippable at every step; the demo card shows value before sign-up. */
export default function Onboarding() {
  const { t } = useTranslation();
  const c = useTheme();
  const prefs = usePrefs();
  const [i, setI] = useState(0);
  const step = STEPS[i] ?? 'welcome';
  const finish = () => {
    prefs.set({ onboarded: true });
    router.replace('/');
  };
  const finishWithReminder = async () => {
    // Asked here, right after the user picked a time: contextual, never at cold start.
    const on = await scheduleDailyReminder(prefs.reminderTime, t('reminder.daily')).catch(
      () => false,
    );
    prefs.set({ dailyReminder: on });
    finish();
  };
  const next = () => (i < STEPS.length - 1 ? setI(i + 1) : void finishWithReminder());

  return (
    <SafeAreaView style={[styles.root, { backgroundColor: c.background }]}>
      <View style={styles.top}>
        <Txt variant="caption" muted>
          {t('onboarding.step', { n: i + 1, total: STEPS.length })}
        </Txt>
        <Button kind="ghost" label={t('common.skip')} onPress={finish} testID="onboarding-skip" />
      </View>
      <ScrollView contentContainerStyle={styles.body} nestedScrollEnabled>
        <SampleBanner />
        {step === 'welcome' && <Welcome />}
        {step === 'demo' && <Demo />}
        {step === 'goal' && (
          <Choice title={t('onboarding.goalTitle')}>
            {(['understand', 'memorise', 'both'] as Goal[]).map((g) => (
              <Chip
                key={g}
                label={t(`onboarding.goal.${g}`)}
                selected={prefs.goal === g}
                onPress={() => prefs.set({ goal: g })}
              />
            ))}
          </Choice>
        )}
        {step === 'minutes' && (
          <Choice title={t('onboarding.minutesTitle')}>
            {([5, 10, 20] as const).map((m) => (
              <Chip
                key={m}
                label={t('common.minutes', { count: m })}
                selected={prefs.dailyMinutes === m}
                onPress={() => prefs.set({ dailyMinutes: m })}
              />
            ))}
          </Choice>
        )}
        {step === 'language' && (
          <Choice title={t('onboarding.langTitle')}>
            {(
              [
                ['en', 'English'],
                ['ha', 'Hausa'],
              ] as [UiLocale, string][]
            ).map(([k, label]) => (
              <Chip
                key={k}
                label={label}
                selected={prefs.locale === k}
                onPress={() => prefs.set({ locale: k, showHausa: k === 'ha' || prefs.showHausa })}
              />
            ))}
          </Choice>
        )}
        {step === 'reminder' && (
          <Choice title={t('onboarding.reminderTitle')}>
            {REMINDERS.map((r) => (
              <Chip
                key={r.key}
                label={t(`onboarding.reminder.${r.key}`)}
                selected={prefs.reminderTime === r.time}
                onPress={() => prefs.set({ reminderTime: r.time })}
              />
            ))}
          </Choice>
        )}
        {step === 'signin' && (
          <View style={{ gap: spacing.md }}>
            <Txt variant="headline">{t('onboarding.signInTitle')}</Txt>
            <Txt muted>{t('onboarding.signInBody')}</Txt>
            <EmailSignIn onDone={() => void finishWithReminder()} />
            <Txt variant="caption" muted>
              {t('onboarding.guestNote')}
            </Txt>
          </View>
        )}
      </ScrollView>
      <View style={styles.footer}>
        {i > 0 ? (
          <Button kind="ghost" label={t('common.back')} onPress={() => setI(i - 1)} />
        ) : (
          <View />
        )}
        <View style={{ flex: 1 }}>
          <Button
            testID="onboarding-continue"
            label={step === 'signin' ? t('onboarding.guest') : t('common.continue')}
            onPress={next}
          />
        </View>
      </View>
    </SafeAreaView>
  );
}

function Welcome() {
  const { t } = useTranslation();
  const ayah = useAyah('38:29');
  return (
    <View style={{ gap: spacing.lg }}>
      <Logo size={96} />
      <Txt variant="display">{t('onboarding.welcomeTitle')}</Txt>
      <Txt muted variant="title">
        {t('onboarding.welcomeBody')}
      </Txt>
      {ayah.data ? (
        <View style={{ gap: spacing.sm }}>
          <QuranText>{ayah.data.text_uthmani}</QuranText>
          <Txt muted>
            {ayah.data.translations.find((x) => x.language === 'en')?.text} ({ayah.data.verse_key})
          </Txt>
        </View>
      ) : null}
    </View>
  );
}

function Demo() {
  const { t } = useTranslation();
  const ayah = useAyah('1:5');
  const card = useCard('1:5');
  return (
    <View style={{ gap: spacing.lg }}>
      <Txt variant="headline">{t('onboarding.demoTitle')}</Txt>
      <Txt muted>{t('onboarding.demoBody')}</Txt>
      {ayah.isLoading ? <AyahLoader /> : null}
      {ayah.isError ? (
        <EmptyState
          title={t('today.apiDown')}
          actionLabel={t('common.retry')}
          onAction={() => void ayah.refetch()}
        />
      ) : null}
      {ayah.data ? <TadabburCard ayah={ayah.data} card={card.data} compact /> : null}
    </View>
  );
}

function Choice({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <View style={{ gap: spacing.lg }}>
      <Txt variant="headline" accessibilityRole="header">
        {title}
      </Txt>
      <View accessibilityRole="radiogroup" style={styles.chips}>
        {children}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  top: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: spacing.lg,
  },
  body: { padding: spacing.lg, gap: spacing.xl, paddingBottom: spacing.xxxl },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
  footer: { flexDirection: 'row', gap: spacing.md, padding: spacing.lg, alignItems: 'center' },
});
