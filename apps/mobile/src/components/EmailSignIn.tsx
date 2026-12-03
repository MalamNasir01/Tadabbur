import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { StyleSheet, TextInput, View } from 'react-native';

import { sendEmailCode, verifyEmailCode } from '@/lib/account';
import { radii, spacing, useTheme } from '@/theme';

import { Button } from './Button';
import { toast } from './Toast';
import { Txt } from './Txt';

const EMAIL = /^\S+@\S+\.\S+$/;

/** Two steps: email → 6-digit code from the inbox → signed in. */
export function EmailSignIn({ onDone }: { onDone?: () => void }) {
  const { t } = useTranslation();
  const c = useTheme();
  const [email, setEmail] = useState('');
  const [code, setCode] = useState('');
  const [sent, setSent] = useState(false);
  const [busy, setBusy] = useState(false);
  const input = [
    styles.input,
    { borderColor: c.border, color: c.text, backgroundColor: c.background },
  ];

  const send = async () => {
    setBusy(true);
    try {
      await sendEmailCode(email);
      setSent(true);
      toast(t('signin.codeSent', { email: email.trim() }));
    } catch {
      toast(t('signin.sendFailed'));
    } finally {
      setBusy(false);
    }
  };
  const verify = async () => {
    setBusy(true);
    try {
      await verifyEmailCode(email, code);
      toast(t('signin.done'));
      onDone?.();
    } catch {
      toast(t('signin.badCode'));
    } finally {
      setBusy(false);
    }
  };

  return (
    <View style={{ gap: spacing.sm }}>
      <TextInput
        value={email}
        onChangeText={(v) => {
          setEmail(v);
          setSent(false);
        }}
        placeholder="you@example.com"
        placeholderTextColor={c.textMuted}
        keyboardType="email-address"
        autoCapitalize="none"
        autoComplete="email"
        textContentType="emailAddress"
        accessibilityLabel={t('account.email')}
        style={input}
        testID="signin-email"
      />
      {!sent ? (
        <Button
          label={t('signin.sendCode')}
          disabled={busy || !EMAIL.test(email)}
          onPress={() => void send()}
          testID="signin-send"
        />
      ) : (
        <>
          <Txt variant="caption" muted>
            {t('signin.enterCode')}
          </Txt>
          <TextInput
            value={code}
            onChangeText={(v) => setCode(v.replace(/\D/g, '').slice(0, 6))}
            placeholder="123456"
            placeholderTextColor={c.textMuted}
            keyboardType="number-pad"
            autoComplete="one-time-code"
            textContentType="oneTimeCode"
            accessibilityLabel={t('signin.code')}
            style={[input, styles.code]}
            testID="signin-code"
          />
          <Button
            label={t('signin.verify')}
            disabled={busy || code.length !== 6}
            onPress={() => void verify()}
            testID="signin-verify"
          />
          <Button
            kind="ghost"
            label={t('signin.resend')}
            disabled={busy}
            onPress={() => void send()}
          />
        </>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  input: {
    borderWidth: 1,
    borderRadius: radii.md,
    paddingHorizontal: spacing.md,
    minHeight: 48,
    fontSize: 16,
  },
  code: { letterSpacing: 8, fontSize: 22, textAlign: 'center' },
});
