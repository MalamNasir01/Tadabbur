import { StyleSheet, View } from 'react-native';

import { spacing, useTheme } from '@/theme';

import { Button } from './Button';
import { Txt } from './Txt';

export function EmptyState({
  icon,
  title,
  body,
  actionLabel,
  onAction,
}: {
  icon?: React.ReactNode;
  title: string;
  body?: string;
  actionLabel?: string;
  onAction?: () => void;
}) {
  const c = useTheme();
  return (
    <View style={[styles.base, { borderColor: c.border }]}>
      {icon}
      <Txt variant="title" style={styles.center}>
        {title}
      </Txt>
      {body ? (
        <Txt muted style={styles.center}>
          {body}
        </Txt>
      ) : null}
      {actionLabel && onAction ? (
        <Button kind="secondary" label={actionLabel} onPress={onAction} />
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  base: { alignItems: 'center', gap: spacing.sm, padding: spacing.xl },
  center: { textAlign: 'center' },
});
