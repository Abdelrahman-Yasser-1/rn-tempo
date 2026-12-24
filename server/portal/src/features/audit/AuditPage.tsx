import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { listAudit } from 'api/contract/admin/reports.ts';
import { useTranslation } from 'react-i18next';

import { request } from '../../shared/api/request.ts';
import { useFormat } from '../../shared/i18n/format.ts';
import { QueryView } from '../../shared/ui/Message.tsx';
import { Page } from '../../shared/ui/Page.tsx';
import { Pager, usePage } from '../../shared/ui/Pager.tsx';
import { Table } from '../../shared/ui/Table.tsx';
import styles from './audit.module.css';
import { flatten, type Change } from './changes.ts';

function ChangeLine({ field, from, to }: Change) {
  const { t } = useTranslation();
  const show = (value: unknown) => {
    if (typeof value === 'boolean') {
      return t(value ? 'common.yes' : 'common.no');
    }
    if (value === null || value === undefined || value === '') {
      return t('audit.nothing');
    }
    return typeof value === 'string' ? value : JSON.stringify(value);
  };
  return (
    <li>
      <bdi className={styles['field']}>{field}</bdi>
      <span className={styles['values']}>
        <del>{show(from)}</del> <ins>{show(to)}</ins>
      </span>
    </li>
  );
}

export function AuditPage() {
  const { t, i18n } = useTranslation();
  const { moment } = useFormat();
  const page = usePage();
  const audit = useQuery({
    queryKey: ['audit', page],
    queryFn: ({ signal }) => request(listAudit, { query: { page } }, signal),
    placeholderData: keepPreviousData,
  });
  // An entry can be older, or newer, than the texts of this website. Its own words are better than none.
  const say = (key: string, fallback: string, values = {}) =>
    i18n.exists(key) ? t(key as 'audit.title', values) : fallback;
  const sayTarget = (target: string) => {
    const [kind = '', id = ''] = target.split(':');
    return say(`audit.targets.${kind}`, target, { id });
  };
  return (
    <Page title={t('audit.title')} lead={t('audit.lead')}>
      <QueryView query={audit}>
        {({ items, total, pageSize }) =>
          total === 0 ? (
            <p>{t('audit.empty')}</p>
          ) : (
            <>
              <Table
                label={t('audit.title')}
                columns={[
                  t('audit.when'),
                  t('audit.who'),
                  t('audit.what'),
                  t('audit.target'),
                  t('audit.changes'),
                ]}
              >
                {items.map(({ id, at, admin, action, target, changes }) => (
                  <tr key={id}>
                    <td>
                      <time dateTime={at}>{moment(at)}</time>
                    </td>
                    <td>{admin}</td>
                    <td>{say(`audit.actions.${action}`, action)}</td>
                    <td>{sayTarget(target)}</td>
                    <td>
                      <ul className={styles['changes']}>
                        {flatten(changes).map((change) => (
                          <ChangeLine key={change.field} {...change} />
                        ))}
                      </ul>
                    </td>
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
