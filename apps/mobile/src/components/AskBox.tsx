import { useMutation } from '@tanstack/react-query';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { StyleSheet, TextInput, View } from 'react-native';

import { api, ApiError } from '@/api/client';
import { radii, spacing, useTheme } from '@/theme';

import { Badge } from './Badge';
import { Button } from './Button';
import { Txt } from './Txt';

/** Grounded Q&A (§11.2): answers only from this ayah's sources, or a polite refusal. */
export function AskBox({ verseKey }: { verseKey: string }) {
  const { t } = useTranslation();
  const c = useTheme();
  const [q, setQ] = useState('');
  const ask = useMutation({ mutationFn: () => api.ask(verseKey, q.trim()) });
  const err = ask.error instanceof ApiError ? ask.error.status : null;

  return (
    <View style={[styles.box, { borderColor: c.border, backgroundColor: c.surface }]}>
      <Txt variant="label">{t('ask.title')}</Txt>
      <TextInput
        value={q}
        onChangeText={setQ}
        placeholder={t('ask.placeholder')}
        placeholderTextColor={c.textMuted}
        accessibilityLabel={t('ask.title')}
        multiline
        maxLength={500}
        style={[
          styles.input,
          { borderColor: c.border, color: c.text, backgroundColor: c.background },
        ]}
      />
      <Button
        kind="secondary"
        label={t('ask.submit')}
        disabled={q.trim().length < 3}
        loading={ask.isPending}
        onPress={() => ask.mutate()}
      />
      {ask.data ? (
        <View style={{ gap: spacing.sm }} accessibilityLiveRegion="polite">
          {ask.data.is_sample ? <Badge tone="sample" icon="⚠" label={t('sample')} /> : null}
          <Txt>{ask.data.refused ? `ⓘ ${ask.data.answer}` : ask.data.answer}</Txt>
          {ask.data.sources.length ? (
            <Txt variant="caption" muted>
              {t('ask.sources')}: {ask.data.sources.map((s) => s.display_ref).join(' · ')}
            </Txt>
          ) : null}
        </View>
      ) : null}
      {ask.isError ? (
        <Txt color={c.feedback.wrong}>
          ✕ {err === 429 ? t('ask.tooMany') : err === 403 ? t('ask.kidMode') : t('ask.failed')}
        </Txt>
      ) : null}
      <Txt variant="caption" muted>
        {t('ask.note')}
      </Txt>
    </View>
  );
}

const styles = StyleSheet.create({
  box: { borderWidth: 1, borderRadius: radii.lg, padding: spacing.lg, gap: spacing.md },
  input: {
    borderWidth: 1,
    borderRadius: radii.md,
    minHeight: 72,
    padding: spacing.md,
    fontSize: 16,
    fontFamily: 'Inter',
    textAlignVertical: 'top',
  },
});
