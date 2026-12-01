import { useQuery, useQueryClient } from '@tanstack/react-query';
import { router } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { Pressable, StyleSheet, Switch, View } from 'react-native';

import { api } from '@/api/client';
import { AccountSection } from '@/components/AccountSection';
import { Button } from '@/components/Button';
import { Card } from '@/components/Card';
import { Chip } from '@/components/Chip';
import { QuranText } from '@/components/QuranText';
import { Screen } from '@/components/Screen';
import { SegmentedTabs } from '@/components/SegmentedTabs';
import { Txt } from '@/components/Txt';
import { env } from '@/config/env';
import { deletePack, listPacks } from '@/lib/packs';
import { cancelDailyReminder, scheduleDailyReminder } from '@/lib/reminders';
import { type ThemePref, usePrefs } from '@/store/prefs';
import { spacing, typography, useTheme } from '@/theme';

/** Settings (§12.5.9) — the M1 subset. Account, consents and kid mode arrive in M5. */
export default function SettingsScreen() {
  const { t } = useTranslation();
  const c = useTheme();
  const p = usePrefs();
  const qc = useQueryClient();
  const packs = useQuery({ queryKey: ['packs'], queryFn: listPacks });
  const meta = useQuery({ queryKey: ['meta'], queryFn: api.meta, retry: false });
  const { min, max } = { min: typography.quran.minSize, max: typography.quran.maxSize };

  return (
    <Screen edges={[]}>
      <Txt variant="headline" accessibilityRole="header">
        {t('settings.title')}
      </Txt>

      <Section title={t('settings.language')}>
        <View style={styles.chips}>
          <Chip
            label="English"
            selected={p.locale === 'en'}
            onPress={() => p.set({ locale: 'en' })}
          />
          <Chip
            label="Hausa"
            selected={p.locale === 'ha'}
            onPress={() => p.set({ locale: 'ha' })}
          />
        </View>
      </Section>

      <Section title={t('settings.theme')}>
        <SegmentedTabs<ThemePref>
          value={p.theme}
          onChange={(theme) => p.set({ theme })}
          options={(['system', 'light', 'dark', 'highContrast'] as ThemePref[]).map((k) => ({
            key: k,
            label: t(`settings.themes.${k}`),
          }))}
        />
      </Section>

      <Section title={`${t('settings.fontSize')} · ${p.quranFontSize}`}>
        <QuranText>بِسْمِ ٱللَّهِ ٱلرَّحْمَـٰنِ ٱلرَّحِيمِ</QuranText>
        <View style={styles.chips}>
          <Button
            kind="secondary"
            label="A−"
            disabled={p.quranFontSize <= min}
            onPress={() => p.set({ quranFontSize: Math.max(min, p.quranFontSize - 2) })}
          />
          <Button
            kind="secondary"
            label="A+"
            disabled={p.quranFontSize >= max}
            onPress={() => p.set({ quranFontSize: Math.min(max, p.quranFontSize + 2) })}
          />
        </View>
      </Section>

      <Card>
        <Toggle
          label={t('settings.showHausa')}
          value={p.showHausa}
          onChange={(v) => p.set({ showHausa: v })}
        />
        <Toggle
          label={t('settings.dailyReminder', { time: p.reminderTime })}
          value={p.dailyReminder}
          onChange={async (v) => {
            const on = v ? await scheduleDailyReminder(p.reminderTime, t('reminder.daily')) : false;
            if (!v) await cancelDailyReminder();
            p.set({ dailyReminder: on });
          }}
        />
        <Toggle
          label={t('settings.lowData')}
          hint={t('settings.lowDataHint')}
          value={p.lowData}
          onChange={(v) => p.set({ lowData: v })}
        />
      </Card>

      <Section title={t('settings.downloads')}>
        {packs.data?.length ? (
          packs.data.map((pk) => (
            <View key={pk.packId} style={styles.packRow}>
              <Txt style={{ flex: 1 }}>
                {pk.packId} · {Math.round(pk.bytes / 1024)} KB
              </Txt>
              <Button
                kind="ghost"
                label="✕"
                accessibilityHint={t('reader.removeDownload')}
                onPress={async () => {
                  await deletePack(pk.packId);
                  await qc.invalidateQueries();
                }}
              />
            </View>
          ))
        ) : (
          <Txt muted>{t('settings.noDownloads')}</Txt>
        )}
      </Section>

      <AccountSection />

      <Section title={t('settings.attributions')}>
        <Txt muted>{t('settings.attributionBody')}</Txt>
        <Txt variant="caption" muted>
          {t('settings.serverInfo')}: {env.apiUrl} ·{' '}
          {meta.data ? (meta.data.mock_mode ? 'MOCK_MODE' : 'live') : '—'}
        </Txt>
      </Section>

      <Button
        kind="secondary"
        label={t('settings.resetOnboarding')}
        onPress={() => {
          p.set({ onboarded: false });
          router.replace('/onboarding');
        }}
      />
      {__DEV__ ? (
        <Button
          kind="ghost"
          label={t('settings.components')}
          onPress={() => router.push('/dev/components')}
        />
      ) : null}
      <Txt variant="caption" muted style={{ color: c.textMuted }}>
        Tadabbur 0.0.1
      </Txt>
    </Screen>
  );
}

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <View style={{ gap: spacing.sm }}>
      <Txt variant="label" muted accessibilityRole="header">
        {title}
      </Txt>
      {children}
    </View>
  );
}

function Toggle({
  label,
  hint,
  value,
  onChange,
}: {
  label: string;
  hint?: string;
  value: boolean;
  onChange: (v: boolean) => void;
}) {
  const c = useTheme();
  return (
    <Pressable
      accessibilityRole="switch"
      accessibilityState={{ checked: value }}
      accessibilityLabel={label}
      onPress={() => onChange(!value)}
      style={styles.toggle}
    >
      <View style={{ flex: 1 }}>
        <Txt>{label}</Txt>
        {hint ? (
          <Txt variant="caption" muted>
            {hint}
          </Txt>
        ) : null}
      </View>
      <Switch value={value} onValueChange={onChange} trackColor={{ true: c.primary }} />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
  toggle: { flexDirection: 'row', alignItems: 'center', minHeight: 48, gap: spacing.md },
  packRow: { flexDirection: 'row', alignItems: 'center' },
});
