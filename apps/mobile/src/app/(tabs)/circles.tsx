import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { router } from 'expo-router';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { StyleSheet, TextInput } from 'react-native';

import { api, ApiError } from '@/api/client';
import { AyahLoader } from '@/components/AyahLoader';
import { Button } from '@/components/Button';
import { Card } from '@/components/Card';
import { EmptyState } from '@/components/EmptyState';
import { Screen } from '@/components/Screen';
import { toast } from '@/components/Toast';
import { Txt } from '@/components/Txt';
import { usePrefs } from '@/store/prefs';
import { radii, spacing, useTheme } from '@/theme';

/** Circles (§12.5.8): study groups with an invite code; the creator is the teacher. */
export default function CirclesTab() {
  const { t } = useTranslation();
  const c = useTheme();
  const qc = useQueryClient();
  const kidMode = usePrefs((s) => s.kidMode);
  const circles = useQuery({ queryKey: ['circles'], queryFn: api.circles, enabled: !kidMode });
  const [name, setName] = useState('');
  const [code, setCode] = useState('');
  const open = (id: string) => router.push({ pathname: '/circle/[id]', params: { id } });
  const onErr = (e: unknown) =>
    toast(
      e instanceof ApiError && e.status === 404
        ? t('circles.badCode')
        : e instanceof ApiError && e.status === 403
          ? t('circles.kidMode')
          : t('ask.failed'),
    );
  const create = useMutation({
    mutationFn: () => api.createCircle(name.trim()),
    onSuccess: (x) => {
      setName('');
      void qc.invalidateQueries({ queryKey: ['circles'] });
      open(x.id);
    },
    onError: onErr,
  });
  const join = useMutation({
    mutationFn: () => api.joinCircle(code.trim()),
    onSuccess: (x) => {
      setCode('');
      void qc.invalidateQueries({ queryKey: ['circles'] });
      open(x.id);
    },
    onError: onErr,
  });
  const input = [
    styles.input,
    { borderColor: c.border, color: c.text, backgroundColor: c.surface },
  ];

  if (kidMode) {
    return (
      <Screen>
        <Txt variant="headline" accessibilityRole="header">
          {t('tabs.circles')}
        </Txt>
        <EmptyState title={t('circles.kidModeTitle')} body={t('circles.kidModeBody')} />
      </Screen>
    );
  }
  return (
    <Screen>
      <Txt variant="headline" accessibilityRole="header">
        {t('tabs.circles')}
      </Txt>
      {circles.isLoading ? <AyahLoader /> : null}
      {circles.data?.length ? (
        circles.data.map((x) => (
          <Card key={x.id} accessibilityLabel={x.name} onPress={() => open(x.id)}>
            <Txt variant="title">{x.name}</Txt>
            <Txt variant="caption" muted>
              {x.role === 'teacher' ? `🎓 ${t('circles.youTeach')}` : t('circles.member')} ·{' '}
              {t('circles.members', { count: x.members })}
            </Txt>
          </Card>
        ))
      ) : !circles.isLoading ? (
        <EmptyState title={t('circles.emptyTitle')} body={t('circles.emptyBody')} />
      ) : null}

      <Card>
        <Txt variant="label">{t('circles.join')}</Txt>
        <TextInput
          value={code}
          onChangeText={setCode}
          placeholder={t('circles.codePlaceholder')}
          placeholderTextColor={c.textMuted}
          autoCapitalize="characters"
          autoCorrect={false}
          maxLength={12}
          accessibilityLabel={t('circles.join')}
          style={input}
        />
        <Button
          kind="secondary"
          label={t('circles.joinButton')}
          disabled={code.trim().length < 4}
          loading={join.isPending}
          onPress={() => join.mutate()}
        />
      </Card>
      <Card>
        <Txt variant="label">{t('circles.create')}</Txt>
        <TextInput
          value={name}
          onChangeText={setName}
          placeholder={t('circles.namePlaceholder')}
          placeholderTextColor={c.textMuted}
          maxLength={80}
          accessibilityLabel={t('circles.create')}
          style={input}
        />
        <Button
          label={t('circles.createButton')}
          disabled={!name.trim()}
          loading={create.isPending}
          onPress={() => create.mutate()}
        />
        <Txt variant="caption" muted>
          {t('circles.createHint')}
        </Txt>
      </Card>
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
});
