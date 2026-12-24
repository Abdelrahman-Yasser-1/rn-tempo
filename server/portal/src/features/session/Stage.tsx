import type { ReactNode } from 'react';

import { LanguageSelect } from '../../shared/i18n/LanguageSelect.tsx';
import { Brand } from '../../shared/ui/Brand.tsx';
import { Page } from '../../shared/ui/Page.tsx';
import styles from './session.module.css';

type Props = { title: string; lead?: string; children?: ReactNode };

/** The frame of the pages that need nobody signed in. */
export function Stage({ title, lead, children }: Props) {
  return (
    <div className={styles['stage']}>
      <header className={styles['brand']}>
        <Brand />
      </header>
      <main className={styles['sheet']}>
        <Page title={title} lead={lead}>
          {children}
        </Page>
        <LanguageSelect />
      </main>
    </div>
  );
}
