import { useTranslation } from 'react-i18next';
import { Link } from 'react-router';

import { useFormat } from '../../shared/i18n/format.ts';
import { buttonClass } from '../../shared/ui/Button.tsx';
import { QueryView } from '../../shared/ui/Message.tsx';
import { Page } from '../../shared/ui/Page.tsx';
import { Pager, usePage } from '../../shared/ui/Pager.tsx';
import { Table } from '../../shared/ui/Table.tsx';
import { useMay } from '../session/session.ts';
import styles from './notifications.module.css';
import { titleIn, useNotifications } from './notifications.ts';
import { Recipient } from './Recipient.tsx';

export function NotificationsPage() {
  const { t, i18n } = useTranslation();
  const { moment, number } = useFormat();
  const maySend = useMay()('notifications:send');
  const notifications = useNotifications(usePage());
  return (
    <Page title={t('notifications.title')} lead={t('notifications.lead')}>
      {maySend ? (
        <div>
          <Link to="/notifications/new" className={buttonClass('primary')}>
            {t('notifications.write')}
          </Link>
        </div>
      ) : null}
      <QueryView query={notifications}>
        {({ items, total, pageSize }) =>
          total === 0 ? (
            <p>{t('notifications.none')}</p>
          ) : (
            <>
              <Table
                label={t('notifications.title')}
                columns={[
                  t('notifications.name'),
                  t('notifications.to'),
                  t('notifications.topic'),
                  t('notifications.sentAt'),
                  t('notifications.readers'),
                  t('common.status'),
                ]}
              >
                {items.map(({ id, to, topic, texts, createdAt, readers, takenBackAt }) => (
                  <tr key={id}>
                    <td className={styles['title']}>
                      <Link to={`/notifications/${id}`}>
                        <bdi>{titleIn(texts, i18n.language)}</bdi>
                      </Link>
                    </td>
                    <td>
                      <Recipient to={to} />
                    </td>
                    <td>{t(`notifications.topics.${topic}`)}</td>
                    <td className={styles['time']}>{moment(createdAt)}</td>
                    <td>{number(readers)}</td>
                    <td>{t(takenBackAt ? 'notifications.takenBack' : 'notifications.sent')}</td>
                  </tr>
                ))}
              </Table>
              <Pager total={total} pageSize={pageSize} />
            </>
          )
        }
      </QueryView>
    </Page>
  );
}
