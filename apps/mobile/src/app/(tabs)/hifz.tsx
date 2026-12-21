import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import type { Surah } from '@tadabbur/shared-types';
import { router } from 'expo-router';
import BookOpen from 'lucide-react-native/icons/book-open';
import Mic from 'lucide-react-native/icons/mic';
import Search from 'lucide-react-native/icons/search';
import Trash2 from 'lucide-react-native/icons/trash-2';
import { useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ActivityIndicator, Pressable, StyleSheet, Text, TextInput, View } from 'react-native';

import { ApiError, api, type HifzPlan } from '@/api/client';
import { useSurahs } from '@/api/hooks';
import { AyahLoader } from '@/components/AyahLoader';
import { Button } from '@/components/Button';
import { Card } from '@/components/Card';
import { Chip } from '@/components/Chip';
import { EmptyState } from '@/components/EmptyState';
import { MushafShelf } from '@/components/MushafShelf';
import { AyahMarker, Ornament } from '@/components/Ornament';
import { ProgressRing } from '@/components/ProgressRing';
import { Screen } from '@/components/Screen';
import { toast } from '@/components/Toast';
import { Txt } from '@/components/Txt';
import { sections } from '@/lib/hifz';
import { pageOfSurah } from '@/lib/mushaf';
import { radii, spacing, typography, useTheme } from '@/theme';

/** Hifz Studio (§12.5.5): your plans, and any surah of the Quran to start a new one. */
export default function HifzTab() {
  const { t } = useTranslation();
  const c = useTheme();
  const qc = useQueryClient();
  const plans = useQuery({ queryKey: ['plans'], queryFn: api.plans });
  const surahs = useSurahs();
  const [query, setQuery] = useState('');
  const [open, setOpen] = useState<number | null>(null);
  const [confirm, setConfirm] = useState<string | null>(null);

  const openPlan = (p: HifzPlan) =>
    router.push({
      pathname: '/recite/[range]',
      params: { range: `${p.ayah_start}-${p.ayah_end}`, plan: p.id },
    });

  const create = useMutation({
    mutationFn: ({ surah, from, to }: { surah: number; from: number; to: number }) =>
      api.createPlan(`${surah}:${from}`, `${surah}:${to}`),
    onSuccess: (p) => {
      void qc.invalidateQueries({ queryKey: ['plans'] });
      openPlan(p);
    },
    onError: (e) => {
      if (__DEV__) console.warn('hifz: create plan failed', e);
      toast(e instanceof ApiError && e.status === 409 ? t('hifz.tooManyPlans') : t('ask.failed'));
    },
  });
  const remove = useMutation({
    mutationFn: (id: string) => api.removePlan(id),
    onSuccess: () => {
      setConfirm(null);
      toast(t('hifz.planRemoved'));
      void qc.invalidateQueries({ queryKey: ['plans'] });
    },
    onError: () => toast(t('ask.failed')),
  });

  const list = useMemo(() => {
    const q = query.trim().toLowerCase();
    const all = (surahs.data ?? []).filter((s) => s.available_ayahs > 0);
    if (!q) return all;
    return all.filter(
      (s) =>
        String(s.number) === q ||
        s.name_simple.toLowerCase().includes(q) ||
        s.name_arabic.includes(query.trim()) ||
        (s.name_translated ?? '').toLowerCase().includes(q),
    );
  }, [surahs.data, query]);

  const start = (s: Surah) => {
    const parts = sections(s.available_ayahs);
    if (parts.length === 1) create.mutate({ surah: s.number, from: 1, to: s.available_ayahs });
    else setOpen(open === s.number ? null : s.number);
  };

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

      <MushafShelf />

      {plans.isLoading ? <AyahLoader /> : null}
      {plans.data?.length ? (
        <View style={{ gap: spacing.md }}>
          <Txt variant="label" color={c.accentText} style={styles.caps}>
            {t('hifz.myPlans')} · {plans.data.length}/12
          </Txt>
          {plans.data.map((p) => (
            <Card key={p.id}>
              <View style={styles.planRow}>
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel={`${p.ayah_start} – ${p.ayah_end}`}
                  onPress={() => openPlan(p)}
                  style={styles.planMain}
                >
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
                </Pressable>
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel={t('hifz.removePlan')}
                  hitSlop={8}
                  onPress={() => setConfirm(confirm === p.id ? null : p.id)}
                  style={styles.trash}
                >
                  <Trash2 size={18} color={c.textMuted} />
                </Pressable>
              </View>
              {confirm === p.id ? (
                <View style={[styles.confirm, { backgroundColor: c.container }]}>
                  <Txt style={{ flex: 1 }}>{t('hifz.removeAsk')}</Txt>
                  <Button
                    kind="ghost"
                    label={t('common.cancel')}
                    onPress={() => setConfirm(null)}
                  />
                  <Button
                    label={t('hifz.remove')}
                    loading={remove.isPending}
                    onPress={() => remove.mutate(p.id)}
                  />
                </View>
              ) : null}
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
        <View style={[styles.search, { backgroundColor: c.surface, borderColor: c.border }]}>
          <Search size={18} color={c.textMuted} />
          <TextInput
            value={query}
            onChangeText={setQuery}
            placeholder={t('hifz.searchSurah')}
            placeholderTextColor={c.textMuted}
            accessibilityLabel={t('hifz.searchSurah')}
            autoCorrect={false}
            style={[styles.searchInput, { color: c.text }]}
          />
        </View>
        {surahs.isLoading ? <AyahLoader /> : null}
        <View style={styles.grid}>
          {list.map((s) => {
            const parts = sections(s.available_ayahs);
            const busy = create.isPending && create.variables?.surah === s.number;
            return (
              <View key={s.number} style={{ gap: spacing.sm }}>
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel={`${s.number}. ${s.name_simple}, ${t('hifz.ayahCount', { count: s.available_ayahs })}`}
                  accessibilityState={{
                    expanded: parts.length > 1 ? open === s.number : undefined,
                  }}
                  disabled={create.isPending}
                  onPress={() => start(s)}
                  style={({ pressed }) => [
                    styles.surah,
                    {
                      backgroundColor: c.surface,
                      borderColor: busy || open === s.number ? c.brandAccent : c.border,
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
                      {parts.length > 1
                        ? ` · ${t('hifz.inSections', { count: parts.length })}`
                        : ''}
                    </Txt>
                  </View>
                  {busy ? <ActivityIndicator color={c.primary} /> : null}
                  <Text style={[styles.arabic, { color: c.text }]}>{s.name_arabic}</Text>
                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel={t('mushaf.openSurah', { name: s.name_simple })}
                    hitSlop={6}
                    onPress={() =>
                      router.push({
                        pathname: '/mushaf/[page]',
                        params: { page: String(pageOfSurah(s.number)) },
                      })
                    }
                    style={[styles.openBook, { backgroundColor: c.container }]}
                  >
                    <BookOpen size={18} color={c.onContainer} />
                  </Pressable>
                </Pressable>
                {open === s.number ? (
                  <View style={styles.chips}>
                    {parts.map(([a, b]) => (
                      <Chip
                        key={a}
                        label={t('hifz.section', { from: a, to: b })}
                        onPress={() => create.mutate({ surah: s.number, from: a, to: b })}
                      />
                    ))}
                  </View>
                ) : null}
              </View>
            );
          })}
        </View>
        {!surahs.isLoading && !list.length ? (
          <Txt muted style={{ textAlign: 'center' }}>
            {t('hifz.noSurah')}
          </Txt>
        ) : null}
      </View>
    </Screen>
  );
}

const styles = StyleSheet.create({
  hero: { borderRadius: radii.xl, padding: spacing.xl, gap: spacing.sm, overflow: 'hidden' },
  heroOrnament: { position: 'absolute', right: -50, top: -50 },
  caps: { textTransform: 'uppercase', letterSpacing: 1.2 },
  planRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  planMain: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: spacing.md },
  go: { width: 44, height: 44, borderRadius: 22, alignItems: 'center', justifyContent: 'center' },
  trash: { width: 36, height: 44, alignItems: 'center', justifyContent: 'center' },
  confirm: {
    borderRadius: radii.lg,
    padding: spacing.md,
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    gap: spacing.sm,
  },
  search: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    borderWidth: 1,
    borderRadius: radii.lg,
    paddingHorizontal: spacing.md,
    minHeight: 48,
  },
  searchInput: { flex: 1, fontSize: 16, paddingVertical: spacing.sm },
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
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm, paddingLeft: spacing.sm },
  arabic: { fontFamily: typography.family.arabicUi, fontSize: 20 },
  openBook: {
    width: 40,
    height: 40,
    borderRadius: 20,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
