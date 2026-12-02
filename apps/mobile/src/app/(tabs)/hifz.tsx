import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { router } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { ActivityIndicator, StyleSheet, View } from 'react-native';

import { api } from '@/api/client';
import { useSurahs } from '@/api/hooks';
import { AyahLoader } from '@/components/AyahLoader';
import { Button } from '@/components/Button';
import { Card } from '@/components/Card';
import { Chip } from '@/components/Chip';
import { EmptyState } from '@/components/EmptyState';
import { Screen } from '@/components/Screen';
import { toast } from '@/components/Toast';
import { Txt } from '@/components/Txt';
import { spacing, useTheme } from '@/theme';

/** Hifz Studio (§12.5.5): your plans, and a quick way to start one from the launch selection. */
export default function HifzTab() {
  const { t } = useTranslation();
  const c = useTheme();
  const qc = useQueryClient();
  const plans = useQuery({ queryKey: ['plans'], queryFn: api.plans });
  const surahs = useSurahs();
  const create = useMutation({
    mutationFn: async (n: number) => {
      const s = await api.surah(n, 'en');
      const first = s.ayahs[0]?.verse_key;
      const last = s.ayahs[s.ayahs.length - 1]?.verse_key;
      if (!first || !last) throw new Error('not available');
      return api.createPlan(first, last);
    },
    onSuccess: (p) => {
      void qc.invalidateQueries({ queryKey: ['plans'] });
      router.push({
        pathname: '/recite/[range]',
        params: { range: `${p.ayah_start}-${p.ayah_end}`, plan: p.id },
      });
    },
    onError: (e) => {
      if (__DEV__) console.warn('hifz: create plan failed', e);
      toast(t('ask.failed'));
    },
  });
  const choices = (surahs.data ?? []).filter(
    (s) => s.available_ayahs > 0 && s.available_ayahs <= 30,
  );

  return (
    <Screen>
      <Txt variant="headline" accessibilityRole="header">
        {t('tabs.hifz')}
      </Txt>
      {plans.isLoading ? <AyahLoader /> : null}
      {plans.data?.length ? (
        <View style={{ gap: spacing.md }}>
          <Txt variant="label" muted>
            {t('hifz.myPlans')}
          </Txt>
          {plans.data.map((p) => (
            <Card
              key={p.id}
              accessibilityLabel={`${p.ayah_start} – ${p.ayah_end}`}
              onPress={() =>
                router.push({
                  pathname: '/recite/[range]',
                  params: { range: `${p.ayah_start}-${p.ayah_end}`, plan: p.id },
                })
              }
            >
              <Txt variant="title">
                {p.ayah_start} – {p.ayah_end}
              </Txt>
              <Txt variant="caption" muted>
                {t('hifz.sessions', { count: p.sessions })}
                {p.best_accuracy !== null ? ` · ${t('hifz.best', { value: p.best_accuracy })}` : ''}
              </Txt>
            </Card>
          ))}
        </View>
      ) : !plans.isLoading ? (
        <EmptyState title={t('hifz.emptyTitle')} body={t('hifz.emptyBody')} />
      ) : null}

      <View style={{ gap: spacing.sm }}>
        <Txt variant="label" muted>
          {t('hifz.startPlan')}
        </Txt>
        <View accessibilityRole="radiogroup" style={styles.chips}>
          {choices.map((s) => (
            <Chip
              key={s.number}
              label={`${s.number}. ${s.name_simple}`}
              onPress={() => create.mutate(s.number)}
            />
          ))}
        </View>
        {create.isPending ? <ActivityIndicator color={c.primary} /> : null}
      </View>
      <Button kind="ghost" label={t('hifz.fromQuran')} onPress={() => router.push('/quran')} />
    </Screen>
  );
}

const styles = StyleSheet.create({
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
});
