import { useTranslation } from 'react-i18next';

import { ListGroup, ListItem } from '@shared/components';

import { useWhatsNewEntry } from './useWhatsNewEntry';

/** Row for the Home screen that opens What's new. */
export function WhatsNewEntry() {
  const { t } = useTranslation('whats-new');
  const vm = useWhatsNewEntry();

  return (
    <ListGroup>
      <ListItem
        title={t('entry.title')}
        subtitle={t('entry.hint')}
        leading={{ type: 'icon', name: 'speakerphone', tone: 'orange' }}
        showChevron
        accessibilityLabel={t('entry.title')}
        onPress={vm.onPress}
        testID="home.whats-new"
      />
    </ListGroup>
  );
}
