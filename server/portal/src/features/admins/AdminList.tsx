import { GRANTABLE_ROLES } from 'api/contract/admin/roles.ts';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';

import { useFormat } from '../../shared/i18n/format.ts';
import { Button } from '../../shared/ui/Button.tsx';
import { ConfirmDialog } from '../../shared/ui/ConfirmDialog.tsx';
import { ErrorNotice, Notice } from '../../shared/ui/Message.tsx';
import { Table } from '../../shared/ui/Table.tsx';
import { useSignedIn } from '../session/session.ts';
import { useChangeAdmin, type Admin, type AdminChange, type GrantableRole } from './admins.ts';
import styles from './admins.module.css';

export function AdminList({ admins }: { admins: readonly Admin[] }) {
  const { t } = useTranslation();
  const { day } = useFormat();
  const me = useSignedIn();
  const change = useChangeAdmin();
  const [asking, setAsking] = useState<AdminChange>();

  const run = (what: AdminChange) => {
    change.mutate(what, {
      onSettled: () => {
        setAsking(undefined);
      },
    });
  };
  const done = ({ admin: { name }, role, disabled }: AdminChange) =>
    role
      ? t('admins.changed', { name, role: t(`roles.${role}`) })
      : t(disabled ? 'admins.disabledDone' : 'admins.enabledDone', { name });

  return (
    <>
      {change.isSuccess ? <Notice tone="success">{done(change.variables)}</Notice> : null}
      <ErrorNotice error={change.error} />
      <Table
        label={t('admins.title')}
        columns={[
          t('admins.name'),
          t('admins.role'),
          t('common.status'),
          t('admins.since'),
          t('admins.actions'),
        ]}
      >
        {admins.map((admin) => (
          <tr key={admin.id}>
            <td>
              <strong>{admin.name}</strong>
              {admin.id === me.id ? ` (${t('admins.you')})` : null}
              <br />
              <bdi>{admin.email}</bdi>
            </td>
            <td>
              {admin.role === 'owner' ? (
                t('roles.owner')
              ) : (
                <select
                  className={styles['role']}
                  aria-label={t('admins.roleOf', { name: admin.name })}
                  // Shows the saved role until the question is answered with yes.
                  value={admin.role}
                  disabled={change.isPending}
                  onChange={({ target }) => {
                    setAsking({ admin, role: target.value as GrantableRole });
                  }}
                >
                  {GRANTABLE_ROLES.map((role) => (
                    <option key={role} value={role}>
                      {t(`roles.${role}`)}
                    </option>
                  ))}
                </select>
              )}
            </td>
            <td>{t(admin.disabled ? 'admins.disabled' : 'admins.active')}</td>
            <td>{day(admin.createdAt)}</td>
            <td>
              {admin.role === 'owner' ? null : (
                <Button
                  aria-label={t(admin.disabled ? 'admins.enableOf' : 'admins.disableOf', {
                    name: admin.name,
                  })}
                  disabled={change.isPending}
                  onClick={() => {
                    if (admin.disabled) {
                      run({ admin, disabled: false });
                    } else {
                      setAsking({ admin, disabled: true });
                    }
                  }}
                >
                  {t(admin.disabled ? 'admins.enable' : 'admins.disable')}
                </Button>
              )}
            </td>
          </tr>
        ))}
      </Table>
      {asking ? (
        <ConfirmDialog
          title={
            asking.role
              ? t('admins.changeTitle', {
                  name: asking.admin.name,
                  role: t(`roles.${asking.role}`),
                })
              : t('admins.disableTitle', { name: asking.admin.name })
          }
          confirm={t(asking.role ? 'admins.change' : 'admins.disable')}
          look={asking.role ? 'primary' : 'danger'}
          isBusy={change.isPending}
          onConfirm={() => {
            run(asking);
          }}
          onCancel={() => {
            setAsking(undefined);
          }}
        >
          <p>{asking.role ? t(`roleHelp.${asking.role}`) : t('admins.disableText')}</p>
        </ConfirmDialog>
      ) : null}
    </>
  );
}
