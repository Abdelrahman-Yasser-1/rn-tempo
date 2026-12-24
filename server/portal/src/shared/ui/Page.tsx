import { useEffect, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';

import styles from './ui.module.css';

type Props = { title: string; lead?: ReactNode; children?: ReactNode };

export function Page({ title, lead, children }: Props) {
  const { t } = useTranslation();
  const portal = t('portal');
  useEffect(() => {
    document.title = `${title} | ${portal}`;
  }, [title, portal]);
  return (
    <div className={styles['page']}>
      <header className={styles['pageHeader']}>
        <h1>{title}</h1>
        {lead ? <p className={styles['lead']}>{lead}</p> : null}
      </header>
      {children}
    </div>
  );
}
