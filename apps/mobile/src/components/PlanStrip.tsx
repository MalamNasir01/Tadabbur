import { useMutation, useQueryClient } from '@tanstack/react-query';
import type { Surah } from '@tadabbur/shared-types';
import { router } from 'expo-router';
import Trash2 from 'lucide-react-native/icons/trash-2';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Pressable, ScrollView, StyleSheet, View } from 'react-native';

import { api, type HifzPlan } from '@/api/client';
import { spacing, useTheme } from '@/theme';

import { Button } from './Button';
import { Card } from './Card';
import { ProgressRing } from './ProgressRing';
import { toast } from './Toast';
import { Txt } from './Txt';

/** Your plans, side by side above the shelf: tap one to carry on reciting. */
export function PlanStrip({ plans, surahs }: { plans: HifzPlan[]; surahs: Surah[] }) {
  const { t } = useTranslation();
  const c = useTheme();
  const qc = useQueryClient();
  const [confirm, setConfirm] = useState<string | null>(null);
  const remove = useMutation({
    mutationFn: (id: string) => api.removePlan(id),
    onSuccess: () => {
      setConfirm(null);
      toast(t('hifz.planRemoved'));
      void qc.invalidateQueries({ queryKey: ['plans'] });
    },
    onError: () => toast(t('ask.failed')),
  });
  return (
    <View style={{ gap: spacing.sm }}>
      <Txt variant="label" color={c.accentText} style={styles.caps}>
        {t('hifz.myPlans')} · {plans.length}/12
      </Txt>
      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        style={styles.bleed}
        contentContainerStyle={styles.strip}
        snapToInterval={CARD + spacing.md}
        decelerationRate="fast"
      >
        {plans.map((p) => {
          const [s, a] = p.ayah_start.split(':');
          const name = surahs.find((x) => String(x.number) === s)?.name_simple ?? s!;
          const part = t('shelf.part', { from: a, to: p.ayah_end.split(':')[1] });
          if (confirm === p.id) {
            return (
              <Card key={p.id} style={styles.card}>
                <Txt variant="label">{t('hifz.removeAsk')}</Txt>
                <View style={styles.row}>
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
              </Card>
            );
          }
          return (
            <Card
              key={p.id}
              style={styles.card}
              accessibilityLabel={`${name}. ${part}`}
              onPress={() =>
                router.push({
                  pathname: '/recite/[range]',
                  params: { range: `${p.ayah_start}-${p.ayah_end}`, plan: p.id },
                })
              }
            >
              <View style={styles.row}>
                <ProgressRing
                  value={p.best_accuracy ?? 0}
                  size={52}
                  label={t('hifz.best', { value: p.best_accuracy ?? 0 })}
                />
                <View style={{ flex: 1 }}>
                  <Txt variant="bodyStrong" numberOfLines={1}>
                    {name}
                  </Txt>
                  <Txt variant="caption" muted>
                    {part}
                  </Txt>
                  <Txt variant="caption" muted>
                    {t('hifz.sessions', { count: p.sessions })}
                  </Txt>
                </View>
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel={t('hifz.removePlan')}
                  hitSlop={6}
                  onPress={() => setConfirm(p.id)}
                  style={styles.trash}
                >
                  <Trash2 size={18} color={c.textMuted} />
                </Pressable>
              </View>
            </Card>
          );
        })}
      </ScrollView>
    </View>
  );
}

const CARD = 264;
const styles = StyleSheet.create({
  caps: { textTransform: 'uppercase', letterSpacing: 1.2 },
  bleed: { marginHorizontal: -spacing.lg },
  strip: { paddingHorizontal: spacing.lg, paddingVertical: spacing.xs, gap: spacing.md },
  card: { width: CARD, minHeight: 88, justifyContent: 'center' },
  row: { flexDirection: 'row', alignItems: 'center', gap: spacing.md },
  trash: { width: 36, height: 44, alignItems: 'center', justifyContent: 'center' },
});
