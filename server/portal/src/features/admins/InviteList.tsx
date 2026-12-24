import { useTranslation } from 'react-i18next';

import { useFormat } from '../../shared/i18n/format.ts';
import { Button } from '../../shared/ui/Button.tsx';
import { ErrorNotice, Notice } from '../../shared/ui/Message.tsx';
import { Section } from '../../shared/ui/Section.tsx';
import { Table } from '../../shared/ui/Table.tsx';
import { useWithdraw, type Invite } from './admins.ts';

export function InviteList({ invites }: { invites: readonly Invite[] }) {
  const { t } = useTranslation();
  const { moment } = useFormat();
  const withdraw = useWithdraw();
  return (
    <Section title={t('admins.invites')}>
      <ErrorNotice error={withdraw.error} />
      {withdraw.isSuccess ? <Notice tone="success">{t('admins.withdrawn')}</Notice> : null}
      {invites.length === 0 ? (
        <p>{t('admins.noInvites')}</p>
      ) : (
        <Table
          label={t('admins.invites')}
          columns={[t('admins.email'), t('admins.role'), t('admins.until'), t('admins.actions')]}
        >
          {invites.map((invite) => (
            <tr key={invite.id}>
              <td>
                <bdi>{invite.email}</bdi>
              </td>
              <td>{t(`roles.${invite.role}`)}</td>
              <td>{moment(invite.expiresAt)}</td>
              <td>
                <Button
                  aria-label={t('admins.withdrawOf', { email: invite.email })}
                  disabled={withdraw.isPending}
                  onClick={() => {
                    withdraw.mutate(invite);
                  }}
                >
                  {t('admins.withdraw')}
                </Button>
              </td>
            </tr>
          ))}
        </Table>
      )}
    </Section>
  );
}
