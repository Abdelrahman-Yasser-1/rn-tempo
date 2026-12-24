import { GRANTABLE_ROLES } from 'api/contract/admin/roles.ts';
import { useState, type SubmitEvent } from 'react';
import { useTranslation } from 'react-i18next';

import { ApiError } from '../../shared/api/request.ts';
import { Button } from '../../shared/ui/Button.tsx';
import { SelectField, TextField } from '../../shared/ui/Field.tsx';
import { textOf } from '../../shared/ui/form.ts';
import { ErrorNotice, Notice } from '../../shared/ui/Message.tsx';
import { Section } from '../../shared/ui/Section.tsx';
import { useInvite, type GrantableRole } from './admins.ts';
import styles from './admins.module.css';

export function InviteForm() {
  const { t } = useTranslation();
  const invite = useInvite();
  // The role with the fewest rights. Whoever needs more gets it on purpose.
  const [role, setRole] = useState<GrantableRole>('viewer');

  function submit(event: SubmitEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    invite.mutate(
      { email: textOf(form)('email'), role },
      {
        onSuccess: () => {
          form.reset();
        },
      },
    );
  }

  const status = invite.error instanceof ApiError ? invite.error.status : undefined;
  const problem = {
    409: t('admins.isOwner'),
    502: t('admins.notSent'),
  }[status ?? 0];
  return (
    <Section title={t('admins.invite')}>
      <p className={styles['help']}>{t('admins.inviteHint')}</p>
      <form className={styles['invite']} onSubmit={submit}>
        <TextField
          label={t('admins.email')}
          error={status === 400 && t('admins.emailError')}
          name="email"
          type="email"
          dir="ltr"
          autoComplete="off"
          required
        />
        <SelectField
          label={t('admins.role')}
          hint={t(`roleHelp.${role}`)}
          value={role}
          onChange={({ target }) => {
            setRole(target.value as GrantableRole);
          }}
        >
          {GRANTABLE_ROLES.map((name) => (
            <option key={name} value={name}>
              {t(`roles.${name}`)}
            </option>
          ))}
        </SelectField>
        <div className={styles['send']}>
          <Button type="submit" look="primary" disabled={invite.isPending}>
            {t('admins.send')}
          </Button>
        </div>
      </form>
      {problem ? <Notice tone="error">{problem}</Notice> : <ErrorNotice error={invite.error} />}
      {invite.isSuccess ? (
        <Notice tone="success">{t('admins.sent', { email: invite.data.email })}</Notice>
      ) : null}
    </Section>
  );
}
