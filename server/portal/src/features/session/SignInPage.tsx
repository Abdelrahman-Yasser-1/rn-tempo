import type { SubmitEvent } from 'react';
import { useTranslation } from 'react-i18next';

import { ApiError } from '../../shared/api/request.ts';
import { Button } from '../../shared/ui/Button.tsx';
import { CodeField, TextField } from '../../shared/ui/Field.tsx';
import { textOf } from '../../shared/ui/form.ts';
import { ErrorNotice, Notice } from '../../shared/ui/Message.tsx';
import { useSignIn } from './session.ts';
import styles from './session.module.css';
import { Stage } from './Stage.tsx';

const WRONG_DETAILS = [400, 401];

export function SignInPage() {
  const { t } = useTranslation();
  const { mutate, isPending, error } = useSignIn();

  function submit(event: SubmitEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    const read = textOf(form);
    const details = { email: read('email'), password: read('password'), code: read('code') };
    mutate(details, {
      onError: () => {
        // The code is used up or was wrong. The rest may be right.
        const code = form.elements.namedItem('code') as HTMLInputElement;
        code.value = '';
        code.focus();
      },
    });
  }

  const isRefused = error instanceof ApiError && WRONG_DETAILS.includes(error.status);
  return (
    <Stage title={t('signIn.title')}>
      <form className={styles['form']} onSubmit={submit}>
        <TextField
          label={t('signIn.email')}
          name="email"
          type="email"
          dir="ltr"
          autoComplete="username"
          required
        />
        <TextField
          label={t('signIn.password')}
          name="password"
          type="password"
          dir="ltr"
          autoComplete="current-password"
          required
        />
        <div className={styles['code']}>
          <CodeField label={t('signIn.code')} hint={t('signIn.codeHint')} />
        </div>
        {isRefused ? (
          <Notice tone="error">{t('signIn.failed')}</Notice>
        ) : (
          <ErrorNotice error={error} />
        )}
        <div>
          <Button type="submit" look="primary" disabled={isPending}>
            {t('signIn.submit')}
          </Button>
        </div>
      </form>
      <p className={styles['help']}>{t('signIn.lost')}</p>
    </Stage>
  );
}
