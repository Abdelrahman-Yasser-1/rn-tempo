import type { Permission } from 'api/contract/admin/roles.ts';
import type { ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { Navigate, type RouteObject } from 'react-router';

import { InvitePage } from '../features/session/InvitePage.tsx';
import { useMay, useSignedIn } from '../features/session/session.ts';
import { Button } from '../shared/ui/Button.tsx';
import { Page } from '../shared/ui/Page.tsx';
import { pages } from './pages.tsx';
import { Shell } from './Shell.tsx';

function Guard({ permission, children }: { permission: Permission; children: ReactNode }) {
  const { t } = useTranslation();
  const { role } = useSignedIn();
  const may = useMay();
  if (may(permission)) {
    return children;
  }
  const lead = t('noAccess.text', { role: t(`roles.${role}`) });
  return <Page title={t('noAccess.title')} lead={lead} />;
}

function FirstPage() {
  const { t } = useTranslation();
  const { role } = useSignedIn();
  const may = useMay();
  const first = pages.find(({ permission }) => may(permission));
  if (first) {
    return <Navigate to={first.path} replace />;
  }
  const lead = t('noPages.text', { role: t(`roles.${role}`) });
  return <Page title={t('noPages.title')} lead={lead} />;
}

function UnknownPage() {
  const { t } = useTranslation();
  return <Page title={t('unknownPage.title')} lead={t('unknownPage.text')} />;
}

function Crash() {
  const { t } = useTranslation();
  return (
    <Page title={t('crash.title')} lead={t('crash.text')}>
      <div>
        <Button
          look="primary"
          onClick={() => {
            window.location.reload();
          }}
        >
          {t('crash.reload')}
        </Button>
      </div>
    </Page>
  );
}

export const routes: RouteObject[] = [
  { path: '/invite', element: <InvitePage />, errorElement: <Crash /> },
  {
    path: '/',
    element: <Shell />,
    errorElement: <Crash />,
    children: [
      { index: true, element: <FirstPage /> },
      ...pages.map(({ path, permission, element }) => ({
        path,
        element: <Guard permission={permission}>{element}</Guard>,
        errorElement: <Crash />,
      })),
      { path: '*', element: <UnknownPage /> },
    ],
  },
];
