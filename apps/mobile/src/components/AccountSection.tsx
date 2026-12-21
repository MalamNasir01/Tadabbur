import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { router } from 'expo-router';
import { useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Linking, Pressable, StyleSheet, Switch, TextInput, View } from 'react-native';

import {
  type ConsentType,
  deleteMyAccount,
  exportMyData,
  myConsents,
  myProfile,
  saveProgressWithEmail,
  setConsent,
  setDisplayName,
  setKidMode,
} from '@/lib/account';
import { env } from '@/config/env';
import { usePrefs } from '@/store/prefs';
import { radii, spacing, useTheme } from '@/theme';

import { Button } from './Button';
import { Card } from './Card';
import { EmailSignIn } from './EmailSignIn';
import { toast } from './Toast';
import { Txt } from './Txt';

/** Account, privacy and safety (§5.4, §12.5.9): profile, guest upgrade, consents, kid mode,
 * export, delete. Every consent is separate and revocable. */
export function AccountSection() {
  const { t } = useTranslation();
  const c = useTheme();
  const qc = useQueryClient();
  const prefs = usePrefs();
  const profile = useQuery({ queryKey: ['profile'], queryFn: myProfile });
  const consents = useQuery({ queryKey: ['consents'], queryFn: myConsents });
  const [name, setName] = useState<string | null>(null);
  const [email, setEmail] = useState('');
  const [gate, setGate] = useState<{ a: number; b: number } | null>(null);
  const [answer, setAnswer] = useState('');
  const [confirmDelete, setConfirmDelete] = useState(false);
  const input = [
    styles.input,
    { borderColor: c.border, color: c.text, backgroundColor: c.background },
  ];

  const refresh = () => {
    void qc.invalidateQueries({ queryKey: ['profile'] });
    void qc.invalidateQueries({ queryKey: ['consents'] });
  };
  const consent = useMutation({
    mutationFn: ({ type, on }: { type: ConsentType; on: boolean }) => setConsent(type, on),
    onSuccess: (_d, v) => {
      if (v.type === 'analytics') prefs.set({ analytics: v.on });
      refresh();
    },
    onError: () => toast(t('ask.failed')),
  });
  const kid = useMutation({
    mutationFn: (on: boolean) => setKidMode(on),
    onSuccess: (_d, on) => {
      if (on) prefs.set({ analytics: false });
      setGate(null);
      setAnswer('');
      toast(on ? t('account.kidOn') : t('account.kidOff'));
      refresh();
    },
    onError: () => toast(t('ask.failed')),
  });
  const del = useMutation({
    mutationFn: deleteMyAccount,
    onSuccess: () => {
      toast(t('account.deleted'));
      qc.clear();
      router.replace('/onboarding');
    },
    onError: () => toast(t('account.deleteFailed')),
  });
  const newGate = useMemo(
    () => () =>
      setGate({ a: 7 + Math.floor(Math.random() * 6), b: 6 + Math.floor(Math.random() * 7) }),
    [],
  );
  const has = (k: ConsentType) => !!consents.data?.has(k);
  const isKid = profile.data?.kid_mode ?? prefs.kidMode;

  return (
    <View style={{ gap: spacing.lg }}>
      <Card>
        <Txt variant="title">{t('account.title')}</Txt>
        {profile.data?.isGuest ? (
          <View style={{ gap: spacing.sm }}>
            <Txt muted>{t('account.guestBody')}</Txt>
            <TextInput
              value={email}
              onChangeText={setEmail}
              placeholder="you@example.com"
              placeholderTextColor={c.textMuted}
              keyboardType="email-address"
              autoCapitalize="none"
              autoComplete="email"
              accessibilityLabel={t('account.email')}
              style={input}
            />
            <Button
              label={t('account.saveProgress')}
              disabled={!/^\S+@\S+\.\S+$/.test(email)}
              onPress={async () => {
                try {
                  await saveProgressWithEmail(email);
                  toast(t('account.checkEmail'));
                } catch {
                  toast(t('ask.failed'));
                }
              }}
            />
            <Txt variant="label">{t('signin.haveAccount')}</Txt>
            <EmailSignIn onDone={refresh} />
            <Txt variant="caption" muted>
              {t('account.otherSignIn')}
            </Txt>
          </View>
        ) : profile.data?.email ? (
          <Txt muted>{t('account.signedInAs', { email: profile.data.email })}</Txt>
        ) : null}
        <Txt variant="label">{t('account.displayName')}</Txt>
        <TextInput
          value={name ?? profile.data?.display_name ?? ''}
          onChangeText={setName}
          placeholder={t('account.displayNameHint')}
          placeholderTextColor={c.textMuted}
          maxLength={80}
          accessibilityLabel={t('account.displayName')}
          style={input}
        />
        <Button
          kind="secondary"
          label={t('account.saveName')}
          disabled={name === null}
          onPress={async () => {
            try {
              await setDisplayName(name ?? '');
              setName(null);
              toast(t('account.nameSaved'));
              refresh();
            } catch {
              toast(t('ask.failed'));
            }
          }}
        />
      </Card>

      <Card>
        <Txt variant="title">{t('account.privacy')}</Txt>
        <ConsentRow
          label={t('account.consent.analytics')}
          hint={t('account.consent.analyticsHint')}
          value={has('analytics') && !isKid}
          disabled={isKid}
          onChange={(on) => consent.mutate({ type: 'analytics', on })}
        />
        <ConsentRow
          label={t('account.consent.saveAudio')}
          hint={t('account.consent.saveAudioHint')}
          value={has('save_audio')}
          onChange={(on) => consent.mutate({ type: 'save_audio', on })}
        />
        <ConsentRow
          label={t('account.consent.donateAudio')}
          hint={t('account.consent.donateAudioHint')}
          value={has('donate_audio')}
          disabled={isKid}
          onChange={(on) => consent.mutate({ type: 'donate_audio', on })}
        />
        <ConsentRow
          label={t('account.consent.teacherShare')}
          hint={t('account.consent.teacherShareHint')}
          value={has('teacher_share')}
          onChange={(on) => consent.mutate({ type: 'teacher_share', on })}
        />
      </Card>

      <Card>
        <Txt variant="title">👪 {t('account.kidMode')}</Txt>
        <Txt muted>{t('account.kidModeBody')}</Txt>
        {isKid ? (
          gate ? (
            <ParentGate
              gate={gate}
              answer={answer}
              setAnswer={setAnswer}
              onOk={() => kid.mutate(false)}
            />
          ) : (
            <Button kind="secondary" label={t('account.kidOffButton')} onPress={newGate} />
          )
        ) : gate ? (
          <ParentGate
            gate={gate}
            answer={answer}
            setAnswer={setAnswer}
            onOk={() => kid.mutate(true)}
          />
        ) : (
          <Button label={t('account.kidOnButton')} onPress={newGate} />
        )}
      </Card>

      <Card>
        <Txt variant="title">{t('account.yourData')}</Txt>
        <Button
          kind="secondary"
          label={t('account.export')}
          onPress={() => void exportMyData().catch(() => toast(t('ask.failed')))}
        />
        {!confirmDelete ? (
          <Button kind="ghost" label={t('account.delete')} onPress={() => setConfirmDelete(true)} />
        ) : (
          <View style={[styles.danger, { borderColor: c.feedback.wrong }]}>
            <Txt>{t('account.deleteConfirm')}</Txt>
            <View style={styles.row}>
              <Button
                kind="ghost"
                label={t('common.back')}
                onPress={() => setConfirmDelete(false)}
              />
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={t('account.deleteForever')}
                onPress={() => del.mutate()}
                disabled={del.isPending}
                style={[styles.dangerBtn, { backgroundColor: c.feedback.wrong }]}
              >
                <Txt variant="label" color="#fff">
                  {del.isPending ? '…' : t('account.deleteForever')}
                </Txt>
              </Pressable>
            </View>
          </View>
        )}
        <Txt
          variant="caption"
          muted
          accessibilityRole="link"
          onPress={() => void Linking.openURL(env.deleteAccountUrl)}
          style={{ textDecorationLine: 'underline' }}
        >
          {t('account.deleteWeb', { url: env.deleteAccountUrl.replace(/^https:\/\//, '') })}
        </Txt>
      </Card>
    </View>
  );
}

function ConsentRow({
  label,
  hint,
  value,
  onChange,
  disabled,
}: {
  label: string;
  hint: string;
  value: boolean;
  onChange: (v: boolean) => void;
  disabled?: boolean;
}) {
  const c = useTheme();
  return (
    <View style={styles.toggle}>
      <View style={{ flex: 1 }}>
        <Txt>{label}</Txt>
        <Txt variant="caption" muted>
          {hint}
        </Txt>
      </View>
      <Switch
        accessibilityLabel={label}
        value={value}
        disabled={disabled}
        onValueChange={onChange}
        trackColor={{ true: c.primary }}
      />
    </View>
  );
}

/** A simple grown-up check before changing kid mode (stores' parental-gate guidance). */
function ParentGate({
  gate,
  answer,
  setAnswer,
  onOk,
}: {
  gate: { a: number; b: number };
  answer: string;
  setAnswer: (s: string) => void;
  onOk: () => void;
}) {
  const { t } = useTranslation();
  const c = useTheme();
  return (
    <View style={{ gap: spacing.sm }}>
      <Txt variant="label">{t('account.parentGate', { a: gate.a, b: gate.b })}</Txt>
      <TextInput
        value={answer}
        onChangeText={setAnswer}
        keyboardType="number-pad"
        maxLength={3}
        accessibilityLabel={t('account.parentGate', { a: gate.a, b: gate.b })}
        style={[styles.input, { borderColor: c.border, color: c.text }]}
      />
      <Button
        label={t('account.parentConfirm')}
        disabled={Number(answer) !== gate.a * gate.b}
        onPress={onOk}
      />
    </View>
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
  toggle: { flexDirection: 'row', alignItems: 'center', gap: spacing.md, minHeight: 56 },
  danger: { borderWidth: 1.5, borderRadius: radii.md, padding: spacing.md, gap: spacing.sm },
  row: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm, flexWrap: 'wrap' },
  dangerBtn: {
    minHeight: 48,
    borderRadius: radii.pill,
    paddingHorizontal: spacing.xl,
    justifyContent: 'center',
  },
});
