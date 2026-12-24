import { useTranslation } from 'react-i18next';

import { QueryView } from '../../shared/ui/Message.tsx';
import { Page } from '../../shared/ui/Page.tsx';
import { AdminList } from './AdminList.tsx';
import { useAdmins } from './admins.ts';
import { InviteForm } from './InviteForm.tsx';
import { InviteList } from './InviteList.tsx';

export function AdminsPage() {
  const { t } = useTranslation();
  const lists = useAdmins();
  return (
    <Page title={t('admins.title')} lead={t('admins.lead')}>
      <QueryView query={lists}>
        {({ admins, invites }) => (
          <>
            <AdminList admins={admins} />
            <InviteForm />
            <InviteList invites={invites} />
          </>
        )}
      </QueryView>
    </Page>
  );
}
