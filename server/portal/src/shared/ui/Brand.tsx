import { useTranslation } from 'react-i18next';

import styles from './ui.module.css';

/** The address tells staging and production apart before somebody changes the wrong one. */
export function Brand() {
  const { t } = useTranslation();
  return (
    <div className={styles['brand']}>
      <strong>{t('portal')}</strong>
      <span dir="ltr">{window.location.host}</span>
    </div>
  );
}
