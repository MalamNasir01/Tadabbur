import { useTranslation } from 'react-i18next';

import { EmptyState } from '@/components/EmptyState';
import { Screen } from '@/components/Screen';
import { Txt } from '@/components/Txt';

export default function Tab() {
  const { t } = useTranslation();
  return (
    <Screen>
      <Txt variant="headline" accessibilityRole="header">
        {t('tabs.circles')}
      </Txt>
      <EmptyState title={t('comingSoon')} />
    </Screen>
  );
}
