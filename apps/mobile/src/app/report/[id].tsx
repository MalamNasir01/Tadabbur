import { useQuery } from '@tanstack/react-query';
import { createAudioPlayer } from 'expo-audio';
import { router, Stack, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import Star from 'lucide-react-native/icons/star';
import { Pressable, StyleSheet, View } from 'react-native';

import { api } from '@/api/client';
import { AyahLoader } from '@/components/AyahLoader';
import { Badge } from '@/components/Badge';
import { Button } from '@/components/Button';
import { Card } from '@/components/Card';
import { EmptyState } from '@/components/EmptyState';
import { Ornament } from '@/components/Ornament';
import { ProgressRing } from '@/components/ProgressRing';
import { Screen } from '@/components/Screen';
import { toast } from '@/components/Toast';
import { Txt } from '@/components/Txt';
import { WordToken, type WordStatus } from '@/components/WordToken';
import { wordAudioUrl } from '@/lib/quranAudio';
import { usePrefs } from '@/store/prefs';
import { radii, spacing, useTheme } from '@/theme';

const ICON: Record<string, string> = {
  wrong: '✕',
  skipped: '…',
  extra: '+',
  tashkeel: '◌',
  tajweed: '≈',
};

function playTimes(url: string, times: number) {
  let left = times;
  const p = createAudioPlayer({ uri: url });
  p.addListener('playbackStatusUpdate', (s) => {
    if (s.didJustFinish) {
      left -= 1;
      if (left > 0) {
        void p.seekTo(0);
        p.play();
      } else p.remove();
    }
  });
  p.play();
}

/** Stars and a kind word: encouragement only, never shame (§12.1). */
function Celebrate({ accuracy }: { accuracy: number }) {
  const { t } = useTranslation();
  const c = useTheme();
  const kidMode = usePrefs((s) => s.kidMode);
  const stars = accuracy >= 90 ? 3 : accuracy >= 70 ? 2 : 1;
  const key = accuracy >= 90 ? 'excellent' : accuracy >= 70 ? 'good' : 'start';
  const size = kidMode ? 44 : 30;
  return (
    <View
      accessible
      accessibilityLabel={`${t('hifz.stars', { count: stars })}. ${t(`hifz.cheer.${key}`)}`}
      style={[styles.cheer, { backgroundColor: c.primary }]}
    >
      <Ornament size={180} color={c.onPrimary} opacity={0.08} style={styles.cheerOrnament} />
      <View style={styles.stars}>
        {[0, 1, 2].map((i) => (
          <Star
            key={i}
            size={size}
            color={c.brandAccent}
            fill={i < stars ? c.brandAccent : 'transparent'}
          />
        ))}
      </View>
      <Txt
        variant={kidMode ? 'headline' : 'title'}
        color={c.onPrimary}
        style={{ textAlign: 'center' }}
      >
        {t(`hifz.cheer.${key}`)}
      </Txt>
    </View>
  );
}

/** Session report (§12.5.5): accuracy ring, mistakes by type, weakest ayah, mistake detail. */
export default function Report() {
  const { t } = useTranslation();
  const { id, assignment } = useLocalSearchParams<{ id: string; assignment?: string }>();
  const [submitted, setSubmitted] = useState(false);
  const report = useQuery({ queryKey: ['report', id], queryFn: () => api.report(id) });
  const [open, setOpen] = useState<number | null>(null);
  const r = report.data;

  return (
    <Screen edges={[]}>
      <Stack.Screen options={{ title: t('hifz.report') }} />
      {report.isLoading ? <AyahLoader /> : null}
      {report.isError ? (
        <EmptyState
          title={t('ask.failed')}
          actionLabel={t('common.retry')}
          onAction={() => void report.refetch()}
        />
      ) : null}
      {r ? (
        <>
          <Celebrate accuracy={r.accuracy ?? 0} />
          <View style={styles.top}>
            <ProgressRing
              value={r.accuracy ?? 0}
              size={120}
              label={t('hifz.accuracyLabel', { value: r.accuracy ?? 0 })}
            />
            <View style={{ flex: 1, gap: spacing.xs }}>
              <Txt variant="title">
                {r.ayah_start} – {r.ayah_end}
              </Txt>
              <Txt muted>
                {t('hifz.wordsCorrect', { ok: r.words_correct ?? 0, total: r.words_total ?? 0 })}
              </Txt>
              {r.weakest_ayah ? <Txt>{t('hifz.weakest', { key: r.weakest_ayah })}</Txt> : null}
            </View>
          </View>
          <View style={styles.row}>
            {Object.entries(r.by_type).map(([k, n]) => (
              <Badge key={k} icon={ICON[k]} label={`${t(`hifz.types.${k}`)}: ${n}`} />
            ))}
          </View>
          {r.mistakes.length === 0 ? <EmptyState title={t('hifz.noMistakes')} /> : null}
          {r.mistakes.map((m, i) => (
            <Card key={i}>
              <Pressable
                accessibilityRole="button"
                accessibilityState={{ expanded: open === i }}
                onPress={() => setOpen(open === i ? null : i)}
                style={styles.mistake}
              >
                {m.expected ? (
                  <WordToken text={m.expected} status={m.type as WordStatus} />
                ) : (
                  <Txt>+ {m.heard}</Txt>
                )}
                <Txt variant="caption" muted style={{ flex: 1 }}>
                  {t(`hifz.types.${m.type}`)} {m.verse_key ? `· ${m.verse_key}:${m.position}` : ''}
                </Txt>
              </Pressable>
              {open === i ? (
                <View style={{ gap: spacing.sm }}>
                  <Txt>
                    {t('hifz.heardVsExpected', {
                      heard: m.heard ?? '—',
                      expected: m.expected ?? '—',
                    })}
                  </Txt>
                  {wordAudioUrl(m.audio_url) ? (
                    <View style={styles.row}>
                      <Button
                        kind="secondary"
                        label={`▶ ${t('hifz.playReciter')}`}
                        onPress={() => playTimes(wordAudioUrl(m.audio_url)!, 1)}
                      />
                      <Button
                        kind="secondary"
                        label={t('hifz.practise')}
                        onPress={() => playTimes(wordAudioUrl(m.audio_url)!, 3)}
                      />
                    </View>
                  ) : null}
                </View>
              ) : null}
            </Card>
          ))}
          <Button
            label={t('hifz.again')}
            onPress={() =>
              router.replace({
                pathname: '/recite/[range]',
                params: { range: `${r.ayah_start}-${r.ayah_end}` },
              })
            }
          />
          {assignment ? (
            <Button
              label={submitted ? `✓ ${t('circles.submitted')}` : t('circles.submitToTeacher')}
              disabled={submitted}
              onPress={async () => {
                try {
                  await api.submitAssignment(assignment, id);
                  setSubmitted(true);
                  toast(t('circles.submittedToast'));
                } catch {
                  toast(t('ask.failed'));
                }
              }}
            />
          ) : null}
          <Txt variant="caption" muted>
            {r.model_version} · {t('hifz.privacy')}
          </Txt>
        </>
      ) : null}
    </Screen>
  );
}

const styles = StyleSheet.create({
  cheer: {
    borderRadius: radii.xl,
    padding: spacing.xl,
    gap: spacing.md,
    alignItems: 'center',
    overflow: 'hidden',
  },
  cheerOrnament: { position: 'absolute', left: -50, top: -50 },
  stars: { flexDirection: 'row', gap: spacing.sm },
  top: { flexDirection: 'row', gap: spacing.lg, alignItems: 'center' },
  row: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
  mistake: { flexDirection: 'row', alignItems: 'center', gap: spacing.md, minHeight: 48 },
});
