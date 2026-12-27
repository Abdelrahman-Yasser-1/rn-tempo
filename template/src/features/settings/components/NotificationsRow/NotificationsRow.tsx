import { useTranslation } from 'react-i18next';

import { isPushEnabled } from '@services/push/firebase';
import { ListItem } from '@shared/components';

import { useNotificationsRow } from './useNotificationsRow';

const SUBTITLE_KEYS = {
  granted: 'notifications.on',
  denied: 'notifications.off',
  undetermined: 'notifications.off',
  blocked: 'notifications.blocked',
} as const;

/** Settings row with a switch for push notifications. Hidden when push is off for this environment. */
export function NotificationsRow() {
  const { t } = useTranslation('settings');
  const vm = useNotificationsRow();

  if (!isPushEnabled()) {
    return null;
  }

  return (
    <ListItem
      title={t('notifications.title')}
      subtitle={t(SUBTITLE_KEYS[vm.status])}
      leading={{ type: 'icon', name: 'bell', tone: 'red' }}
      trailing={{ type: 'switch', value: vm.isOn, onValueChange: vm.onToggle }}
      accessibilityLabel={t('notifications.title')}
      testID="settings.notifications"
    />
  );
}
