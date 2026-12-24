import type { ReactNode } from 'react';
import { useTranslation } from 'react-i18next';

import { ApiError } from '../api/request.ts';
import { Button } from './Button.tsx';
import styles from './ui.module.css';

type NoticeProps = { tone: 'error' | 'success'; children: ReactNode };

/** Says what happened. Screen readers read it out when it appears. */
export function Notice({ tone, children }: NoticeProps) {
  return (
    <div className={styles['notice']} data-tone={tone} role={tone === 'error' ? 'alert' : 'status'}>
      <p>{children}</p>
    </div>
  );
}

/** In our words: the texts of the API are English, and meant for developers. */
export function useErrorText(): (error: Error) => string {
  const { t } = useTranslation();
  return (error) => {
    const status = error instanceof ApiError ? error.status : undefined;
    switch (status) {
      case 0:
        return t('errors.offline');
      case 400:
      case 422:
        return t('errors.fields');
      case 403:
        return t('errors.forbidden');
      case 404:
        return t('errors.notFound');
      case 409:
        return t('errors.conflict');
      case 429:
        return t('errors.tooMany');
      default:
        return t('errors.server');
    }
  };
}

export function ErrorNotice({ error }: { error: Error | null }) {
  const errorText = useErrorText();
  return error && <Notice tone="error">{errorText(error)}</Notice>;
}

/** Two people changed the same thing. What this person typed stays on the page until they decide. */
export function Conflict({ onLoad }: { onLoad: () => void }) {
  const { t } = useTranslation();
  return (
    <div className={styles['message']}>
      <Notice tone="error">{t('conflict.text')}</Notice>
      <Button onClick={onLoad}>{t('conflict.load')}</Button>
    </div>
  );
}

type QueryLike<T> = { data: T | undefined; error: Error | null; refetch: () => unknown };

/** Loading and failure look the same on every page. */
export function QueryView<T>({
  query,
  children,
}: {
  query: QueryLike<T>;
  children: (data: T) => ReactNode;
}) {
  const { t } = useTranslation();
  if (query.data !== undefined) {
    return children(query.data);
  }
  if (!query.error) {
    return <p role="status">{t('common.loading')}</p>;
  }
  return (
    <div className={styles['message']}>
      <ErrorNotice error={query.error} />
      <Button onClick={() => void query.refetch()}>{t('common.retry')}</Button>
    </div>
  );
}
