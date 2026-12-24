import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Link, useParams } from 'react-router';

import { useFormat } from '../../shared/i18n/format.ts';
import { Button } from '../../shared/ui/Button.tsx';
import { ConfirmDialog } from '../../shared/ui/ConfirmDialog.tsx';
import { Facts } from '../../shared/ui/Facts.tsx';
import { ErrorNotice, Notice, QueryView } from '../../shared/ui/Message.tsx';
import { Page } from '../../shared/ui/Page.tsx';
import { useMay } from '../session/session.ts';
import { useChangeUser, useUser, type UserAction } from './users.ts';
import styles from './users.module.css';

const DONE = {
  disable: 'users.disabledDone',
  enable: 'users.enabledDone',
  signOut: 'users.signedOutDone',
} as const;

export function UserPage() {
  const { t } = useTranslation();
  const { day, number } = useFormat();
  const may = useMay();
  const id = Number(useParams()['id']);
  const user = useUser(id);
  const change = useChangeUser(id);
  const [asking, setAsking] = useState<'disable' | 'signOut'>();

  const { data } = user;
  const name = data
    ? `${data.firstName} ${data.lastName}`.trim() || data.username
    : t('users.title');
  const run = (action: UserAction) => {
    change.mutate(action, {
      onSettled: () => {
        setAsking(undefined);
      },
    });
  };
  return (
    <Page title={name} lead={<Link to="/users">{t('users.back')}</Link>}>
      {change.isSuccess ? (
        <Notice tone="success">{t(DONE[change.variables], { name })}</Notice>
      ) : null}
      <ErrorNotice error={change.error} />
      <QueryView query={user}>
        {(found) => (
          <>
            <Facts
              items={[
                [t('common.status'), t(found.disabled ? 'users.disabled' : 'users.active')],
                [t('users.username'), <bdi key="username">{found.username}</bdi>],
                [t('users.email'), <bdi key="email">{found.email}</bdi>],
                [t('users.emailVerified'), t(found.emailVerified ? 'common.yes' : 'common.no')],
                [t('users.joined'), day(found.createdAt)],
                [t('users.devices'), number(found.activeSessions)],
              ]}
            />
            <div className={styles['actions']}>
              {may('users:revoke-sessions') ? (
                <Button
                  disabled={found.activeSessions === 0}
                  onClick={() => {
                    setAsking('signOut');
                  }}
                >
                  {t('users.signOut')}
                </Button>
              ) : null}
              {may('users:disable') ? (
                <Button
                  look={found.disabled ? 'primary' : 'danger'}
                  disabled={change.isPending}
                  onClick={() => {
                    if (found.disabled) {
                      run('enable');
                    } else {
                      setAsking('disable');
                    }
                  }}
                >
                  {t(found.disabled ? 'users.enable' : 'users.disable')}
                </Button>
              ) : null}
            </div>
          </>
        )}
      </QueryView>
      {asking ? (
        <ConfirmDialog
          title={t(asking === 'disable' ? 'users.disableTitle' : 'users.signOutTitle', { name })}
          confirm={t(asking === 'disable' ? 'users.disable' : 'users.signOut')}
          isBusy={change.isPending}
          onConfirm={() => {
            run(asking);
          }}
          onCancel={() => {
            setAsking(undefined);
          }}
        >
          <p>{t(asking === 'disable' ? 'users.disableText' : 'users.signOutText')}</p>
        </ConfirmDialog>
      ) : null}
    </Page>
  );
}
