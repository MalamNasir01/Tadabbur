import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { router } from 'expo-router';
import { useTranslation } from 'react-i18next';
import Mic from 'lucide-react-native/icons/mic';
import { ActivityIndicator, Pressable, StyleSheet, Text, View } from 'react-native';

import { api } from '@/api/client';
import { useSurahs } from '@/api/hooks';
import { AyahLoader } from '@/components/AyahLoader';
import { Button } from '@/components/Button';
import { Card } from '@/components/Card';
import { EmptyState } from '@/components/EmptyState';
import { AyahMarker, Ornament } from '@/components/Ornament';
import { ProgressRing } from '@/components/ProgressRing';
import { Screen } from '@/components/Screen';
import { toast } from '@/components/Toast';
import { Txt } from '@/components/Txt';
import { radii, spacing, typography, useTheme } from '@/theme';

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
      <View style={[styles.hero, { backgroundColor: c.primary }]}>
        <Ornament size={200} color={c.onPrimary} opacity={0.08} style={styles.heroOrnament} />
        <Txt variant="headline" color={c.onPrimary} accessibilityRole="header">
          {t('tabs.hifz')}
        </Txt>
        <Txt color={c.onPrimary} style={{ opacity: 0.9 }}>
          {t('hifz.heroBody')}
        </Txt>
      </View>
      {plans.isLoading ? <AyahLoader /> : null}
      {plans.data?.length ? (
        <View style={{ gap: spacing.md }}>
          <Txt variant="label" color={c.accentText} style={styles.caps}>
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
              <View style={styles.planRow}>
                <ProgressRing
                  value={p.best_accuracy ?? 0}
                  size={56}
                  label={t('hifz.best', { value: p.best_accuracy ?? 0 })}
                />
                <View style={{ flex: 1, gap: 2 }}>
                  <Txt variant="title">
                    {p.ayah_start} – {p.ayah_end}
                  </Txt>
                  <Txt variant="caption" muted>
                    {t('hifz.sessions', { count: p.sessions })}
                    {p.best_accuracy !== null
                      ? ` · ${t('hifz.best', { value: p.best_accuracy })}`
                      : ''}
                  </Txt>
                </View>
                <View style={[styles.go, { backgroundColor: c.container }]}>
                  <Mic size={20} color={c.primary} />
                </View>
              </View>
            </Card>
          ))}
        </View>
      ) : !plans.isLoading ? (
        <EmptyState title={t('hifz.emptyTitle')} body={t('hifz.emptyBody')} />
      ) : null}

      <View style={{ gap: spacing.md }}>
        <Txt variant="label" color={c.accentText} style={styles.caps}>
          {t('hifz.startPlan')}
        </Txt>
        <View style={styles.grid}>
          {choices.map((s) => (
            <Pressable
              key={s.number}
              accessibilityRole="button"
              accessibilityLabel={`${s.number}. ${s.name_simple}`}
              disabled={create.isPending}
              onPress={() => create.mutate(s.number)}
              style={({ pressed }) => [
                styles.surah,
                {
                  backgroundColor: c.surface,
                  borderColor:
                    create.variables === s.number && create.isPending ? c.brandAccent : c.border,
                  opacity: pressed ? 0.8 : 1,
                },
              ]}
            >
              <AyahMarker n={s.number} size={32} />
              <View style={{ flex: 1 }}>
                <Txt variant="label" numberOfLines={1}>
                  {s.name_simple}
                </Txt>
                <Txt variant="caption" muted>
                  {t('hifz.ayahCount', { count: s.available_ayahs })}
                </Txt>
              </View>
              <Text style={[styles.arabic, { color: c.text }]}>{s.name_arabic}</Text>
            </Pressable>
          ))}
        </View>
        {create.isPending ? <ActivityIndicator color={c.primary} /> : null}
      </View>
      <Button kind="ghost" label={t('hifz.fromQuran')} onPress={() => router.push('/quran')} />
    </Screen>
  );
}

const styles = StyleSheet.create({
  hero: { borderRadius: radii.xl, padding: spacing.xl, gap: spacing.sm, overflow: 'hidden' },
  heroOrnament: { position: 'absolute', right: -50, top: -50 },
  caps: { textTransform: 'uppercase', letterSpacing: 1.2 },
  planRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.md },
  go: { width: 44, height: 44, borderRadius: 22, alignItems: 'center', justifyContent: 'center' },
  grid: { gap: spacing.sm },
  surah: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    borderWidth: 1,
    borderRadius: radii.lg,
    paddingHorizontal: spacing.md,
    minHeight: 60,
  },
  arabic: { fontFamily: typography.family.arabicUi, fontSize: 20 },
});
