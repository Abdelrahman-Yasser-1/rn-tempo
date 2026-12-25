import { MESSAGE_STATES } from 'api/contract/admin/support.ts';
import { SUPPORT_TOPICS } from 'api/contract/support.ts';
import { useTranslation } from 'react-i18next';
import { Link, useSearchParams } from 'react-router';

import { useFormat } from '../../shared/i18n/format.ts';
import { SelectField } from '../../shared/ui/Field.tsx';
import { QueryView } from '../../shared/ui/Message.tsx';
import { Page } from '../../shared/ui/Page.tsx';
import { Pager, usePage } from '../../shared/ui/Pager.tsx';
import { Table } from '../../shared/ui/Table.tsx';
import { PersonLink } from '../users/PersonLink.tsx';
import styles from './support.module.css';
import { filterOf, startOf, useMessages } from './support.ts';

const EVERY = 'all';

function Filters() {
  const { t } = useTranslation();
  const [params, setParams] = useSearchParams();
  const { state = EVERY, topic = '' } = filterOf(params);
  // Another list starts at its first page.
  const choose = (name: 'state' | 'topic', value: string, usual: string) => {
    setParams((now) => {
      now.delete('page');
      if (value === usual) {
        now.delete(name);
      } else {
        now.set(name, value);
      }
      return now;
    });
  };
  return (
    <div className={styles['filters']}>
      <SelectField
        label={t('common.status')}
        value={state}
        onChange={({ target }) => {
          choose('state', target.value, 'open');
        }}
      >
        {MESSAGE_STATES.map((one) => (
          <option key={one} value={one}>
            {t(`support.states.${one}`)}
          </option>
        ))}
        <option value={EVERY}>{t('support.everyState')}</option>
      </SelectField>
      <SelectField
        label={t('support.topic')}
        value={topic}
        onChange={({ target }) => {
          choose('topic', target.value, '');
        }}
      >
        <option value="">{t('support.everyTopic')}</option>
        {SUPPORT_TOPICS.map((one) => (
          <option key={one} value={one}>
            {t(`support.topics.${one}`)}
          </option>
        ))}
      </SelectField>
    </div>
  );
}

export function SupportPage() {
  const { t } = useTranslation();
  const { moment } = useFormat();
  const [params] = useSearchParams();
  const messages = useMessages(filterOf(params), usePage());
  return (
    <Page title={t('support.title')} lead={t('support.lead')}>
      <Filters />
      <QueryView query={messages}>
        {({ items, total, pageSize }) =>
          total === 0 ? (
            <p>{t('support.none')}</p>
          ) : (
            <>
              <Table
                label={t('support.title')}
                columns={[
                  t('support.message'),
                  t('support.from'),
                  t('support.topic'),
                  t('support.sentAt'),
                  t('common.status'),
                ]}
              >
                {items.map(({ id, from, topic, message, createdAt, closedAt }) => (
                  <tr key={id}>
                    <td className={styles['start']}>
                      <Link to={`/support/${id}`}>
                        <bdi>{startOf(message)}</bdi>
                      </Link>
                    </td>
                    <td>
                      <PersonLink person={from} />
                    </td>
                    <td>{t(`support.topics.${topic}`)}</td>
                    <td className={styles['time']}>{moment(createdAt)}</td>
                    <td>{t(`support.states.${closedAt === null ? 'open' : 'done'}`)}</td>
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
