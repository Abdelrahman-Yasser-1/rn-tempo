import { useEffect } from 'react';
import { useTranslation } from 'react-i18next';
import { useBlocker } from 'react-router';

import { Button } from './Button.tsx';
import { ConfirmDialog } from './ConfirmDialog.tsx';
import styles from './ui.module.css';

type Props = { isSaving: boolean; onDiscard: () => void };

/**
 * Render it inside a form while something is not saved. It holds the button that saves, and asks before
 * the page is left.
 */
export function UnsavedChanges({ isSaving, onDiscard }: Props) {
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
  return (
    <div className={styles['saveBar']}>
      <p>{t('common.unsaved')}</p>
      <div className={styles['actions']}>
        <Button type="submit" look="primary" disabled={isSaving}>
          {t('common.save')}
        </Button>
        <Button disabled={isSaving} onClick={onDiscard}>
          {t('common.discard')}
        </Button>
      </div>
      {blocker.state === 'blocked' ? (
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
      ) : null}
    </div>
  );
}
