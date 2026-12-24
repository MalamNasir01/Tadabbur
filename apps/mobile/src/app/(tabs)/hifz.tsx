import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { palette } from '@tadabbur/design-tokens';
import { router } from 'expo-router';
import BookOpen from 'lucide-react-native/icons/book-open';
import Mic from 'lucide-react-native/icons/mic';
import Search from 'lucide-react-native/icons/search';
import Trash2 from 'lucide-react-native/icons/trash-2';
import { useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Pressable, StyleSheet, Text, TextInput, View } from 'react-native';

import { api, type HifzPlan } from '@/api/client';
import { useSurahs } from '@/api/hooks';
import { AyahLoader } from '@/components/AyahLoader';
import { Button } from '@/components/Button';
import { Card } from '@/components/Card';
import { MushafShelf } from '@/components/MushafShelf';
import { AyahMarker, Ornament } from '@/components/Ornament';
import { ProgressRing } from '@/components/ProgressRing';
import { Screen } from '@/components/Screen';
import { toast } from '@/components/Toast';
import { Txt } from '@/components/Txt';
import { pageOfSurah } from '@/lib/mushaf';
import { usePrefs } from '@/store/prefs';
import { radii, spacing, typography, useTheme } from '@/theme';

/**
 * Hifz Studio (§12.5.5): one way in, the mushaf shelf. Searching swaps the shelf for the matching
 * surahs, so the two are never on screen together. Plans are added from a mushaf page.
 */
export default function HifzTab() {
  const { t } = useTranslation();
  const c = useTheme();
  const qc = useQueryClient();
  const plans = useQuery({ queryKey: ['plans'], queryFn: api.plans });
  const surahs = useSurahs();
  const [query, setQuery] = useState('');
  const last = usePrefs((s) => s.lastMushafPage);
  const [confirm, setConfirm] = useState<string | null>(null);

  const openPlan = (p: HifzPlan) =>
    router.push({
      pathname: '/recite/[range]',
      params: { range: `${p.ayah_start}-${p.ayah_end}`, plan: p.id },
    });

  const openPage = (page: number) =>
    router.push({ pathname: '/mushaf/[page]', params: { page: String(page) } });
  /** "78:1", "78:30" → "An-Naba · 1–30" */
  const planName = (p: HifzPlan) => {
    const [s, a] = p.ayah_start.split(':');
    const name = surahs.data?.find((x) => String(x.number) === s)?.name_simple;
    return `${name ?? s} · ${a}–${p.ayah_end.split(':')[1]}`;
  };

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
    if (!q) return [];
    return (surahs.data ?? []).filter(
      (s) =>
        String(s.number) === q ||
        s.name_simple.toLowerCase().includes(q) ||
        s.name_arabic.includes(query.trim()) ||
        (s.name_translated ?? '').toLowerCase().includes(q),
    );
  }, [surahs.data, query]);

  return (
    <Screen>
      <View style={[styles.hero, { backgroundColor: c.hero }]}>
        <Ornament size={200} color={c.onHero} opacity={0.08} style={styles.heroOrnament} />
        <Txt variant="headline" color={c.onHero} accessibilityRole="header">
          {t('tabs.hifz')}
        </Txt>
        <Txt color={c.onHero} style={{ opacity: 0.9 }}>
          {t('hifz.heroBody')}
        </Txt>
        <View style={{ marginTop: spacing.sm }}>
          <Button
            testID="hifz-open-mushaf"
            kind="accent"
            icon={<BookOpen size={18} color={palette.ink} />}
            label={last ? t('mushaf.continue', { page: last }) : t('mushaf.begin')}
            onPress={() => openPage(last ?? 1)}
          />
        </View>
      </View>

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
      {!query.trim() ? (
        <MushafShelf />
      ) : surahs.isLoading ? (
        <AyahLoader />
      ) : list.length ? (
        <View style={styles.grid}>
          {list.map((s) => (
            <Pressable
              key={s.number}
              accessibilityRole="button"
              accessibilityLabel={t('mushaf.openSurah', { name: s.name_simple })}
              onPress={() => openPage(pageOfSurah(s.number))}
              style={({ pressed }) => [
                styles.surah,
                { backgroundColor: c.surface, borderColor: c.border, opacity: pressed ? 0.8 : 1 },
              ]}
            >
              <AyahMarker n={s.number} size={32} />
              <View style={{ flex: 1 }}>
                <Txt variant="label">{s.name_simple}</Txt>
                <Txt variant="caption" muted>
                  {t('mushaf.page', { n: pageOfSurah(s.number) })}
                </Txt>
              </View>
              <Text style={[styles.arabic, { color: c.text }]}>{s.name_arabic}</Text>
            </Pressable>
          ))}
        </View>
      ) : (
        <Txt muted style={{ textAlign: 'center' }}>
          {t('hifz.noSurah')}
        </Txt>
      )}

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
                  accessibilityLabel={planName(p)}
                  onPress={() => openPlan(p)}
                  style={styles.planMain}
                >
                  <ProgressRing
                    value={p.best_accuracy ?? 0}
                    size={56}
                    label={t('hifz.best', { value: p.best_accuracy ?? 0 })}
                  />
                  <View style={{ flex: 1, gap: 2 }}>
                    <Txt variant="title">{planName(p)}</Txt>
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
        <Txt muted style={{ textAlign: 'center' }}>
          {t('hifz.emptyBody')}
        </Txt>
      ) : null}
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
  arabic: { fontFamily: typography.family.arabicUi, fontSize: 20 },
});
