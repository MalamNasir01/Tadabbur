import { useQuery } from '@tanstack/react-query';
import { Stack, useLocalSearchParams } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { ActivityIndicator } from 'react-native';

import { api, ApiError } from '@/api/client';
import { Card } from '@/components/Card';
import { EmptyState } from '@/components/EmptyState';
import { Screen } from '@/components/Screen';
import { Txt } from '@/components/Txt';

/** Teacher view of one student. Only available while the student shares reports (consent). */
export default function StudentReportScreen() {
  const { t } = useTranslation();
  const { id, circle } = useLocalSearchParams<{ id: string; circle: string }>();
  const r = useQuery({
    queryKey: ['student', id, circle],
    queryFn: () => api.studentReport(id, circle),
    retry: false,
  });
  const blocked = r.error instanceof ApiError && r.error.status === 403;

  return (
    <Screen edges={[]}>
      <Stack.Screen options={{ title: r.data?.student ?? t('circles.studentReport') }} />
      {r.isLoading ? <ActivityIndicator /> : null}
      {blocked ? (
        <EmptyState title={t('circles.notSharingTitle')} body={t('circles.notSharingBody')} />
      ) : null}
      {r.data ? (
        <>
          <Txt variant="label" muted>
            {t('circles.recentSessions')}
          </Txt>
          {r.data.sessions.length === 0 ? <Txt muted>{t('circles.noSessions')}</Txt> : null}
          {r.data.sessions.map((s, i) => (
            <Card key={i}>
              <Txt variant="title">
                {s.ayah_start} – {s.ayah_end} · {s.accuracy ?? '—'}%
              </Txt>
              <Txt variant="caption" muted>
                {new Date(s.started_at).toLocaleString()}
              </Txt>
            </Card>
          ))}
          <Txt variant="label" muted>
            {t('circles.submissions')}
          </Txt>
          {r.data.submissions.map((s, i) => (
            <Card key={i}>
              <Txt>
                {s.title} · {s.accuracy ?? '—'}%
              </Txt>
            </Card>
          ))}
          <Txt variant="label" muted>
            {t('circles.frequentMistakes')}
          </Txt>
          {r.data.frequent_mistakes.map((m, i) => (
            <Card key={i}>
              <Txt>
                {m.verse_key} · {m.word} ×{m.count}
              </Txt>
            </Card>
          ))}
        </>
      ) : null}
    </Screen>
  );
}
