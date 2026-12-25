import { useTranslation } from 'react-i18next';
import { Link, useParams } from 'react-router';

import { useFormat } from '../../shared/i18n/format.ts';
import { Button } from '../../shared/ui/Button.tsx';
import { Facts } from '../../shared/ui/Facts.tsx';
import { ErrorNotice, Notice, QueryView } from '../../shared/ui/Message.tsx';
import { Page } from '../../shared/ui/Page.tsx';
import { Section } from '../../shared/ui/Section.tsx';
import { useMay } from '../session/session.ts';
import { PersonLink } from '../users/PersonLink.tsx';
import styles from './support.module.css';
import { useMarkMessage, useMessage } from './support.ts';

export function MessagePage() {
  const { t } = useTranslation();
  const { moment } = useFormat();
  const mayWrite = useMay()('support:write');
  const id = Number(useParams()['id']);
  const message = useMessage(id);
  const mark = useMarkMessage(id);
  const { data } = message;
  return (
    <Page
      title={data ? t('support.messageFrom', { name: data.from.name }) : t('support.title')}
      lead={<Link to="/support">{t('support.back')}</Link>}
    >
      {mark.isSuccess ? (
        <Notice tone="success">{t(`support.marked.${mark.variables}`)}</Notice>
      ) : null}
      <ErrorNotice error={mark.error} />
      <QueryView query={message}>
        {({ from, topic, message: text, createdAt, closedAt, closedBy }) => (
          <>
            <Facts
              items={[
                [t('common.status'), t(`support.states.${closedAt === null ? 'open' : 'done'}`)],
                [t('support.from'), <PersonLink key="from" person={from} />],
                [
                  t('support.answerTo'),
                  <a key="email" href={`mailto:${from.email}`}>
                    <bdi>{from.email}</bdi>
                  </a>,
                ],
                [t('support.topic'), t(`support.topics.${topic}`)],
                [t('support.sentAt'), moment(createdAt)],
                ...(closedAt === null
                  ? []
                  : ([
                      [t('support.closedAt'), moment(closedAt)],
                      [
                        t('support.closedBy'),
                        closedBy === null ? t('support.adminGone') : <bdi key="by">{closedBy}</bdi>,
                      ],
                    ] as const)),
              ]}
            />
            <Section title={t('support.message')}>
              <p className={styles['message']} dir="auto">
                {text}
              </p>
            </Section>
            {mayWrite ? (
              <div>
                <Button
                  look={closedAt === null ? 'primary' : 'plain'}
                  // Not `disabled`: a disabled button loses the focus, and this one stays in place.
                  aria-disabled={mark.isPending}
                  onClick={() => {
                    if (!mark.isPending) {
                      mark.mutate(closedAt === null ? 'done' : 'open');
                    }
                  }}
                >
                  {t(closedAt === null ? 'support.close' : 'support.reopen')}
                </Button>
              </div>
            ) : null}
          </>
        )}
      </QueryView>
    </Page>
  );
}
