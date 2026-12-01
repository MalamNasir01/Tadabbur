import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Pressable, StyleSheet, TextInput, View } from 'react-native';

import { reportIssue } from '@/api/user';
import { radii, spacing, useTheme } from '@/theme';

import { Button } from './Button';
import { Chip } from './Chip';
import { toast } from './Toast';
import { Txt } from './Txt';

const REASONS = ['inaccurate', 'source', 'offensive', 'other'] as const;

/** "Report an issue" (§12.5.4). Goes to the reviewers' Reports list. */
export function ReportIssue({ reflectionId }: { reflectionId: number | null | undefined }) {
  const { t } = useTranslation();
  const c = useTheme();
  const [open, setOpen] = useState(false);
  const [reason, setReason] = useState<(typeof REASONS)[number]>('inaccurate');
  const [details, setDetails] = useState('');
  const [busy, setBusy] = useState(false);
  if (!reflectionId) return null;
  if (!open) {
    return (
      <Pressable accessibilityRole="button" onPress={() => setOpen(true)} style={styles.link}>
        <Txt variant="label" color={c.textMuted}>
          ⚐ {t('report.title')}
        </Txt>
      </Pressable>
    );
  }
  return (
    <View style={[styles.box, { borderColor: c.border }]}>
      <Txt variant="label">{t('report.title')}</Txt>
      <View accessibilityRole="radiogroup" style={styles.chips}>
        {REASONS.map((r) => (
          <Chip
            key={r}
            label={t(`report.reasons.${r}`)}
            selected={reason === r}
            onPress={() => setReason(r)}
          />
        ))}
      </View>
      <TextInput
        value={details}
        onChangeText={setDetails}
        placeholder={t('report.details')}
        placeholderTextColor={c.textMuted}
        accessibilityLabel={t('report.details')}
        multiline
        maxLength={2000}
        style={[styles.input, { borderColor: c.border, color: c.text }]}
      />
      <View style={styles.chips}>
        <Button kind="ghost" label={t('common.close')} onPress={() => setOpen(false)} />
        <Button
          label={t('report.send')}
          loading={busy}
          onPress={async () => {
            setBusy(true);
            try {
              await reportIssue(reflectionId, reason, details);
              toast(t('report.thanks'));
              setOpen(false);
              setDetails('');
            } catch {
              toast(t('ask.failed'));
            } finally {
              setBusy(false);
            }
          }}
        />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  link: { minHeight: 44, justifyContent: 'center' },
  box: { borderWidth: 1, borderRadius: radii.lg, padding: spacing.lg, gap: spacing.md },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm, alignItems: 'center' },
  input: {
    borderWidth: 1,
    borderRadius: radii.md,
    minHeight: 64,
    padding: spacing.md,
    fontSize: 16,
    fontFamily: 'Inter',
    textAlignVertical: 'top',
  },
});
