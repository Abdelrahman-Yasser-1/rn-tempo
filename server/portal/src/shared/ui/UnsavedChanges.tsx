import { useTranslation } from 'react-i18next';

import { Button } from './Button.tsx';
import { LeaveQuestion } from './LeaveQuestion.tsx';
import styles from './ui.module.css';

type Props = { isSaving: boolean; onDiscard: () => void };

/**
 * Render it inside a form while something is not saved. It holds the button that saves, and asks before
 * the page is left.
 */
export function UnsavedChanges({ isSaving, onDiscard }: Props) {
  const { t } = useTranslation();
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
      <LeaveQuestion />
    </div>
  );
}
