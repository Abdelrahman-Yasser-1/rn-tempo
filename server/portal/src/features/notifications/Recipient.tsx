import type { SentNotification } from 'api/contract/admin/notifications.ts';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router';

export function Recipient({ to }: Pick<SentNotification, 'to'>) {
  const { t } = useTranslation();
  return to ? (
    <Link to={`/users/${to.id}`}>
      <bdi>{to.name.trim() || to.email}</bdi>
    </Link>
  ) : (
    t('notifications.everybody')
  );
}
