import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { router, Stack, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Share, StyleSheet, Switch, TextInput, View } from 'react-native';

import { api } from '@/api/client';
import { AyahLoader } from '@/components/AyahLoader';
import { Badge } from '@/components/Badge';
import { Button } from '@/components/Button';
import { Card } from '@/components/Card';
import { EmptyState } from '@/components/EmptyState';
import { Screen } from '@/components/Screen';
import { toast } from '@/components/Toast';
import { Txt } from '@/components/Txt';
import { ensureSession, supabase } from '@/lib/supabase';
import { radii, spacing, useTheme } from '@/theme';

/** One circle: daily ayah, assignments (Teacher Mode), discussion, members. */
export default function CircleScreen() {
  const { t } = useTranslation();
  const c = useTheme();
  const qc = useQueryClient();
  const { id } = useLocalSearchParams<{ id: string }>();
  const feed = useQuery({ queryKey: ['feed', id], queryFn: () => api.feed(id) });
  const consent = useQuery({
    queryKey: ['consent', 'teacher_share'],
    queryFn: async () => {
      const s = await ensureSession();
      const { data } = await supabase
        .from('consents')
        .select('id')
        .eq('user_id', s.user.id)
        .eq('type', 'teacher_share')
        .is('revoked_at', null);
      return (data ?? []).length > 0;
    },
  });
  const setConsent = useMutation({
    mutationFn: async (on: boolean) => {
      const s = await ensureSession();
      if (on) await supabase.from('consents').insert({ user_id: s.user.id, type: 'teacher_share' });
      else
        await supabase
          .from('consents')
          .update({ revoked_at: new Date().toISOString() })
          .eq('user_id', s.user.id)
          .eq('type', 'teacher_share')
          .is('revoked_at', null);
    },
    onSuccess: () => void qc.invalidateQueries({ queryKey: ['consent'] }),
  });
  const [post, setPost] = useState('');
  const send = useMutation({
    mutationFn: async () => {
      const s = await ensureSession();
      const { error } = await supabase
        .from('circle_posts')
        .insert({ circle_id: id, user_id: s.user.id, body: post.trim() });
      if (error) throw error;
    },
    onSuccess: () => {
      setPost('');
      void qc.invalidateQueries({ queryKey: ['feed', id] });
    },
    onError: () => toast(t('ask.failed')),
  });
  const [title, setTitle] = useState('');
  const [range, setRange] = useState('112:1-112:4');
  const assign = useMutation({
    mutationFn: () => {
      const [a, b] = range.split('-').map((x) => x.trim());
      return api.createAssignment(id, title.trim(), a ?? '', b ?? a ?? '');
    },
    onSuccess: () => {
      setTitle('');
      void qc.invalidateQueries({ queryKey: ['feed', id] });
    },
    onError: () => toast(t('circles.badRange')),
  });

  const f = feed.data;
  const teacher = f?.circle.role === 'teacher';
  const input = [
    styles.input,
    { borderColor: c.border, color: c.text, backgroundColor: c.surface },
  ];

  return (
    <Screen edges={[]}>
      <Stack.Screen options={{ title: f?.circle.name ?? '' }} />
      {feed.isLoading ? <AyahLoader /> : null}
      {f ? (
        <>
          <Card>
            <Txt variant="label" muted>
              {t('circles.inviteCode')}
            </Txt>
            <Txt
              variant="headline"
              selectable
              accessibilityLabel={f.circle.invite_code.split('').join(' ')}
            >
              {f.circle.invite_code}
            </Txt>
            <Button
              kind="secondary"
              label={`↗ ${t('circles.shareCode')}`}
              onPress={() =>
                void Share.share({
                  message: t('circles.shareMessage', {
                    name: f.circle.name,
                    code: f.circle.invite_code,
                  }),
                })
              }
            />
          </Card>

          {f.daily_ayah ? (
            <Card
              onPress={() =>
                router.push({ pathname: '/card/[key]', params: { key: f.daily_ayah! } })
              }
            >
              <Txt variant="label" color={c.secondary}>
                {t('circles.dailyAyah')}
              </Txt>
              <Txt variant="title">{f.daily_ayah}</Txt>
            </Card>
          ) : null}

          {!teacher ? (
            <Card>
              <View style={styles.toggle}>
                <View style={{ flex: 1 }}>
                  <Txt>{t('circles.shareReports')}</Txt>
                  <Txt variant="caption" muted>
                    {t('circles.shareReportsHint')}
                  </Txt>
                </View>
                <Switch
                  accessibilityLabel={t('circles.shareReports')}
                  value={!!consent.data}
                  onValueChange={(v) => setConsent.mutate(v)}
                  trackColor={{ true: c.primary }}
                />
              </View>
            </Card>
          ) : null}

          <Txt variant="label" muted>
            {t('circles.assignments')}
          </Txt>
          {f.assignments.length === 0 ? <Txt muted>{t('circles.noAssignments')}</Txt> : null}
          {f.assignments.map((a) => (
            <Card key={a.id}>
              <Txt variant="title">{a.title}</Txt>
              <Txt variant="caption" muted>
                {a.ayah_start} – {a.ayah_end}
              </Txt>
              {a.submitted ? <Badge icon="✓" label={t('circles.submitted')} /> : null}
              {!teacher ? (
                <Button
                  label={t('circles.startAssignment')}
                  onPress={() =>
                    router.push({
                      pathname: '/recite/[range]',
                      params: { range: `${a.ayah_start}-${a.ayah_end}`, assignment: a.id },
                    })
                  }
                />
              ) : null}
            </Card>
          ))}
          {teacher ? (
            <Card>
              <Txt variant="label">🎓 {t('circles.newAssignment')}</Txt>
              <TextInput
                value={title}
                onChangeText={setTitle}
                placeholder={t('circles.assignmentTitle')}
                placeholderTextColor={c.textMuted}
                style={input}
                accessibilityLabel={t('circles.assignmentTitle')}
              />
              <TextInput
                value={range}
                onChangeText={setRange}
                placeholder="112:1-112:4"
                placeholderTextColor={c.textMuted}
                autoCapitalize="none"
                style={input}
                accessibilityLabel={t('circles.assignmentRange')}
              />
              <Button
                label={t('circles.setAssignment')}
                disabled={!title.trim()}
                loading={assign.isPending}
                onPress={() => assign.mutate()}
              />
            </Card>
          ) : null}

          <Txt variant="label" muted>
            {t('circles.membersTitle', { count: f.members.length })}
          </Txt>
          {f.members.map((m) => (
            <Card
              key={m.user_id}
              onPress={
                teacher && m.role !== 'teacher'
                  ? () =>
                      router.push({
                        pathname: '/student/[id]',
                        params: { id: m.user_id, circle: id },
                      })
                  : undefined
              }
              accessibilityLabel={m.name}
            >
              <Txt>
                {m.role === 'teacher' ? '🎓 ' : ''}
                {m.name}
              </Txt>
              {teacher && m.role !== 'teacher' ? (
                <Txt variant="caption" muted>
                  {m.shares_reports
                    ? `✓ ${t('circles.sharesReports')}`
                    : `⊘ ${t('circles.notSharing')}`}
                </Txt>
              ) : null}
            </Card>
          ))}

          <Txt variant="label" muted>
            {t('circles.discussion')}
          </Txt>
          <Card>
            <TextInput
              value={post}
              onChangeText={setPost}
              placeholder={t('circles.postPlaceholder')}
              placeholderTextColor={c.textMuted}
              multiline
              maxLength={4000}
              style={[input, { minHeight: 72, textAlignVertical: 'top', paddingTop: spacing.sm }]}
              accessibilityLabel={t('circles.postPlaceholder')}
            />
            <Button
              label={t('circles.post')}
              disabled={!post.trim()}
              loading={send.isPending}
              onPress={() => send.mutate()}
            />
          </Card>
          {f.posts.length === 0 ? <EmptyState title={t('circles.noPosts')} /> : null}
          {f.posts.map((p) => (
            <Card key={p.id}>
              <Txt variant="label">
                {p.mine ? t('circles.you') : p.author}{' '}
                <Txt variant="caption" muted>
                  · {new Date(p.created_at).toLocaleString()}
                </Txt>
              </Txt>
              <Txt>{p.body}</Txt>
            </Card>
          ))}
        </>
      ) : null}
    </Screen>
  );
}

const styles = StyleSheet.create({
  input: {
    borderWidth: 1,
    borderRadius: radii.md,
    minHeight: 44,
    paddingHorizontal: spacing.md,
    fontSize: 16,
    fontFamily: 'Inter',
  },
  toggle: { flexDirection: 'row', alignItems: 'center', gap: spacing.md, minHeight: 48 },
});
