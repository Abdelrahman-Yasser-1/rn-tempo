import { useQuery } from '@tanstack/react-query';
import { getOverview } from 'api/contract/admin/reports.ts';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router';

import { request } from '../../shared/api/request.ts';
import { useFormat } from '../../shared/i18n/format.ts';
import { Facts } from '../../shared/ui/Facts.tsx';
import { QueryView } from '../../shared/ui/Message.tsx';
import { Page } from '../../shared/ui/Page.tsx';
import { Section } from '../../shared/ui/Section.tsx';
import { useMay } from '../session/session.ts';
import styles from './overview.module.css';

/** Starts with what matters most: can people use the app right now? */
export function OverviewPage() {
  const { t } = useTranslation();
  const { number } = useFormat();
  const may = useMay();
  const overview = useQuery({
    queryKey: ['overview'],
    queryFn: ({ signal }) => request(getOverview, {}, signal),
  });
  return (
    <Page title={t('overview.title')}>
      <QueryView query={overview}>
        {(data) => (
          <>
            <section className={styles['state']} data-closed={data.maintenance}>
              <h2>{t(data.maintenance ? 'overview.closed' : 'overview.open')}</h2>
              <p>{t(data.maintenance ? 'overview.closedText' : 'overview.openText')}</p>
              {may('config:write') ? (
                <p>
                  <Link to="/app-settings">{t('overview.toSettings')}</Link>
                </p>
              ) : null}
            </section>
            <Facts items={[[t('overview.flags'), number(data.changedFlags)]]} />
            <Section title={t('overview.people')}>
              <Facts
                items={[
                  [t('overview.users'), number(data.users)],
                  [t('overview.newUsers'), number(data.newUsers)],
                  [t('overview.disabledUsers'), number(data.disabledUsers)],
                ]}
              />
            </Section>
            {data.publishedEntries === undefined ? null : (
              <Section title={t('overview.content')}>
                <Facts items={[[t('overview.publishedEntries'), number(data.publishedEntries)]]} />
              </Section>
            )}
          </>
        )}
      </QueryView>
    </Page>
  );
}
