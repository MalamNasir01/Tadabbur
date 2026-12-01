import { Redirect } from 'expo-router';
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { Badge, GradingBadge } from '@/components/Badge';
import { Button } from '@/components/Button';
import { Card } from '@/components/Card';
import { Chip } from '@/components/Chip';
import { EmptyState } from '@/components/EmptyState';
import { ProgressRing } from '@/components/ProgressRing';
import { QuranText } from '@/components/QuranText';
import { Screen } from '@/components/Screen';
import { SegmentedTabs } from '@/components/SegmentedTabs';
import { toast } from '@/components/Toast';
import { Txt } from '@/components/Txt';
import { WordToken } from '@/components/WordToken';
import { spacing } from '@/theme';

/** Component preview (§8.4). Development builds only. */
export default function Components() {
  const [tab, setTab] = useState<'a' | 'b' | 'c'>('a');
  if (!__DEV__) return <Redirect href="/" />;
  return (
    <Screen edges={[]}>
      <Txt variant="display">Display</Txt>
      <Txt variant="headline">Headline</Txt>
      <Txt variant="title">Title · Hausa ɓ ɗ ƙ ʼy</Txt>
      <Txt>Body text</Txt>
      <Txt variant="caption" muted>
        Caption, muted
      </Txt>
      <QuranText>قُلْ هُوَ ٱللَّهُ أَحَدٌ</QuranText>
      <View style={styles.row}>
        <Button label="Primary" onPress={() => toast('Toast message')} />
        <Button kind="secondary" label="Secondary" />
        <Button kind="ghost" label="Ghost" />
        <Button label="Disabled" disabled />
      </View>
      <View style={styles.row}>
        <Chip label="Selected" selected />
        <Chip label="Chip" onPress={() => undefined} />
      </View>
      <View style={styles.row}>
        <Badge tone="sample" icon="⚠" label="Sample" />
        {(['sahih', 'hasan', 'daif', 'disputed', 'unknown'] as const).map((g) => (
          <GradingBadge key={g} grading={g} />
        ))}
      </View>
      <SegmentedTabs
        value={tab}
        onChange={setTab}
        options={[
          { key: 'a', label: 'Meaning' },
          { key: 'b', label: 'Context' },
          { key: 'c', label: 'Lessons' },
        ]}
      />
      <ProgressRing value={86} />
      <Card>
        <Txt variant="label">WordToken states</Txt>
        <View style={styles.row}>
          {(['correct', 'wrong', 'skipped', 'extra', 'tashkeel', 'tajweed'] as const).map((s) => (
            <WordToken key={s} text="ٱللَّهُ" gloss={s} status={s} />
          ))}
        </View>
      </Card>
      <EmptyState
        title="Empty state"
        body="Something helpful goes here."
        actionLabel="Action"
        onAction={() => undefined}
      />
    </Screen>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm, alignItems: 'center' },
});
