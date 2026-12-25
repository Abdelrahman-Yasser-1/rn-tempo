import type { SentNotification } from 'api/contract/admin/notifications.ts';
import { useTranslation } from 'react-i18next';

import { PersonLink } from '../users/PersonLink.tsx';

export function Recipient({ to }: Pick<SentNotification, 'to'>) {
  const { t } = useTranslation();
  return to ? <PersonLink person={to} /> : t('notifications.everybody');
}
