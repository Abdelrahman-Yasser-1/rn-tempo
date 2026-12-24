import { useMutation, useQuery } from '@tanstack/react-query';
import { acceptInvite, openInvite } from 'api/contract/admin/admins.ts';
import type { SubmitEvent } from 'react';
import { useTranslation } from 'react-i18next';
import { Link, useLocation } from 'react-router';

import { ApiError, request } from '../../shared/api/request.ts';
import { Button, buttonClass } from '../../shared/ui/Button.tsx';
import { CodeField, TextField } from '../../shared/ui/Field.tsx';
import { textOf } from '../../shared/ui/form.ts';
import { ErrorNotice, QueryView } from '../../shared/ui/Message.tsx';
import { QrCode } from './QrCode.tsx';
import styles from './session.module.css';
import { Stage } from './Stage.tsx';

const isGone = (error: Error | null) =>
  error instanceof ApiError && (error.status === 404 || error.fields.includes('token'));

export function InvitePage() {
  const { t } = useTranslation();
  // The token comes after `#`, so the browser has not sent it to any server.
  const token = useLocation().hash.slice(1);
  const invite = useQuery({
    queryKey: ['invite', token],
    queryFn: ({ signal }) => request(openInvite, { body: { token } }, signal),
    staleTime: Infinity,
    gcTime: 0,
  });
  const accept = useMutation({
    mutationFn: (account: { name: string; password: string; code: string }) =>
      request(acceptInvite, { body: { token, ...account } }),
  });

  if (accept.isSuccess) {
    return (
      <Stage title={t('invite.doneTitle')} lead={t('invite.doneText')}>
        <div>
          <Link to="/" className={buttonClass('primary')}>
            {t('invite.toSignIn')}
          </Link>
        </div>
      </Stage>
    );
  }
  if (isGone(invite.error) || isGone(accept.error)) {
    return <Stage title={t('invite.goneTitle')} lead={t('invite.goneText')} />;
  }

  function submit(event: SubmitEvent<HTMLFormElement>) {
    event.preventDefault();
    const read = textOf(event.currentTarget);
    accept.mutate({ name: read('name'), password: read('password'), code: read('code') });
  }

  const wrong = accept.error instanceof ApiError ? accept.error.fields : [];
  return (
    <Stage
      title={t('invite.title')}
      lead={
        invite.data &&
        t('invite.lead', { role: t(`roles.${invite.data.role}`), email: invite.data.email })
      }
    >
      <QueryView query={invite}>
        {({ uri, key }) => (
          <>
            <section className={styles['step']}>
              <h2>{t('invite.stepScan')}</h2>
              <p className={styles['help']}>{t('invite.scanHint')}</p>
              <QrCode text={uri} label={t('invite.qrLabel')} />
              <p>
                {t('invite.typeKey')}
                <br />
                <span dir="ltr" className={styles['key']}>
                  {key.replace(/.{4}(?=.)/g, '$& ')}
                </span>
              </p>
            </section>
            <section className={styles['step']}>
              <h2>{t('invite.stepAccount')}</h2>
              <form className={styles['form']} onSubmit={submit}>
                <TextField
                  label={t('invite.name')}
                  hint={t('invite.nameHint')}
                  error={wrong.includes('name') && t('invite.nameError')}
                  name="name"
                  autoComplete="name"
                  required
                  minLength={2}
                  maxLength={100}
                />
                <TextField
                  label={t('invite.password')}
                  hint={t('invite.passwordHint')}
                  error={wrong.includes('password') && t('invite.passwordError')}
                  name="password"
                  type="password"
                  dir="ltr"
                  autoComplete="new-password"
                  required
                  minLength={12}
                  maxLength={200}
                />
                <div className={styles['code']}>
                  <CodeField
                    label={t('invite.code')}
                    hint={t('invite.codeHint')}
                    error={wrong.includes('code') && t('invite.codeError')}
                  />
                </div>
                <ErrorNotice error={accept.error} />
                <div>
                  <Button type="submit" look="primary" disabled={accept.isPending}>
                    {t('invite.submit')}
                  </Button>
                </div>
              </form>
            </section>
          </>
        )}
      </QueryView>
    </Stage>
  );
}
