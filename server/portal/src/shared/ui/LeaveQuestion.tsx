import { useEffect } from 'react';
import { useTranslation } from 'react-i18next';
import { useBlocker } from 'react-router';

import { ConfirmDialog } from './ConfirmDialog.tsx';

/** Render it while something would be lost. It asks before the page is left. */
export function LeaveQuestion() {
  const { t } = useTranslation();
  const blocker = useBlocker(
    ({ currentLocation, nextLocation }) => currentLocation.pathname !== nextLocation.pathname,
  );
  useEffect(() => {
    const ask = (event: BeforeUnloadEvent) => {
      event.preventDefault();
    };
    window.addEventListener('beforeunload', ask);
    return () => {
      window.removeEventListener('beforeunload', ask);
    };
  }, []);
  return blocker.state === 'blocked' ? (
    <ConfirmDialog
      title={t('common.leaveTitle')}
      confirm={t('common.leave')}
      cancel={t('common.stay')}
      onConfirm={() => {
        blocker.proceed();
      }}
      onCancel={() => {
        blocker.reset();
      }}
    >
      <p>{t('common.leaveText')}</p>
    </ConfirmDialog>
  ) : null;
}
