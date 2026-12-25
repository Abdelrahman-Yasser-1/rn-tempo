import type { SentNotification } from 'api/contract/admin/notifications.ts';
import { DEFAULT_LOCALE, type Locale } from 'api/contract/content.ts';
import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Link, useLocation, useParams } from 'react-router';

import { useFormat } from '../../shared/i18n/format.ts';
import { Button } from '../../shared/ui/Button.tsx';
import { ConfirmDialog } from '../../shared/ui/ConfirmDialog.tsx';
import { Facts } from '../../shared/ui/Facts.tsx';
import { LanguagePicker } from '../../shared/ui/LanguagePicker.tsx';
import { ErrorNotice, Notice, QueryView } from '../../shared/ui/Message.tsx';
import { Page } from '../../shared/ui/Page.tsx';
import { Section } from '../../shared/ui/Section.tsx';
import { useMay } from '../session/session.ts';
import { titleIn, useNotification, useTakeBack } from './notifications.ts';
import { Preview } from './Preview.tsx';
import { Recipient } from './Recipient.tsx';

const NOTHING_REFUSED: ReadonlySet<Locale> = new Set();

function Sent({ notification }: { notification: SentNotification }) {
  const { t } = useTranslation();
  const { moment, number } = useFormat();
  const [locale, setLocale] = useState<Locale>(DEFAULT_LOCALE);
  const { to, topic, texts, link, sentBy, createdAt, takenBackAt, readers } = notification;
  return (
    <>
      <Facts
        items={[
          [
            t('common.status'),
            takenBackAt
              ? t('notifications.takenBackAt', { at: moment(takenBackAt) })
              : t('notifications.sent'),
          ],
          [t('notifications.to'), <Recipient key="to" to={to} />],
          [t('notifications.topic'), t(`notifications.topics.${topic}`)],
          [t('notifications.sentAt'), moment(createdAt)],
          [
            t('notifications.sentBy'),
            sentBy === null ? t('notifications.adminGone') : <bdi key="by">{sentBy}</bdi>,
          ],
          [t('notifications.readers'), number(readers)],
          [
            t('notifications.link'),
            link === null ? t('notifications.noLink') : <bdi key="link">{link}</bdi>,
          ],
        ]}
      />
      <LanguagePicker
        chosen={locale}
        isFilled={(one) => texts[one] !== undefined}
        refused={NOTHING_REFUSED}
        onChoose={setLocale}
      />
      <Section title={t('notifications.preview')}>
        <Preview texts={texts} locale={locale} />
      </Section>
    </>
  );
}

export function NotificationPage() {
  const { t, i18n } = useTranslation();
  const maySend = useMay()('notifications:send');
  const id = Number(useParams()['id']);
  const notification = useNotification(id);
  const takeBack = useTakeBack(id);
  const { state } = useLocation() as { state: { isSent?: boolean } | null };
  const [isAsking, setIsAsking] = useState(false);
  const { data } = notification;
  // The browser keeps `state` when the page is loaded again, and it may be taken back by then.
  const isJustSent = state?.isSent === true && data?.takenBackAt === null;
  const isDone = takeBack.isSuccess && !isAsking;
  // The button that opened the question is gone, so the browser cannot give the focus back to it.
  useEffect(() => {
    if (isDone) {
      document.getElementById('main')?.focus();
    }
  }, [isDone]);
  const close = () => {
    setIsAsking(false);
  };
  return (
    <Page
      title={data ? titleIn(data.texts, i18n.language) : t('notifications.title')}
      lead={<Link to="/notifications">{t('notifications.back')}</Link>}
    >
      {takeBack.isSuccess || isJustSent ? (
        <Notice tone="success">
          {t(takeBack.isSuccess ? 'notifications.takenBackDone' : 'notifications.sentDone')}
        </Notice>
      ) : null}
      <ErrorNotice error={takeBack.error} />
      <QueryView query={notification}>
        {(found) => (
          <>
            <Sent notification={found} />
            {maySend && found.takenBackAt === null ? (
              <div>
                <Button
                  look="danger"
                  onClick={() => {
                    setIsAsking(true);
                  }}
                >
                  {t('notifications.takeBack')}
                </Button>
              </div>
            ) : null}
          </>
        )}
      </QueryView>
      {isAsking ? (
        <ConfirmDialog
          title={t('notifications.takeBackTitle')}
          confirm={t('notifications.takeBack')}
          isBusy={takeBack.isPending}
          onConfirm={() => {
            takeBack.mutate(undefined, { onSettled: close });
          }}
          onCancel={close}
        >
          <p>{t('notifications.takeBackText')}</p>
        </ConfirmDialog>
      ) : null}
    </Page>
  );
}
