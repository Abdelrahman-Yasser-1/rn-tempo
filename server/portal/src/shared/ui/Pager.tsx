import { useTranslation } from 'react-i18next';
import { useSearchParams } from 'react-router';

import { useFormat } from '../i18n/format.ts';
import { Button } from './Button.tsx';
import styles from './ui.module.css';

/** The page is part of the address, so that Back works and a link shows the same list. */
export function usePage(): number {
  const [search] = useSearchParams();
  const page = Number(search.get('page') ?? 1);
  return Number.isInteger(page) && page > 0 ? page : 1;
}

export function Pager({ total, pageSize }: { total: number; pageSize: number }) {
  const { t } = useTranslation();
  const { number } = useFormat();
  const page = usePage();
  const [, setSearch] = useSearchParams();
  const go = (to: number) => () => {
    setSearch((search) => {
      search.set('page', String(to));
      return search;
    });
  };
  if (total <= pageSize && page === 1) {
    return null;
  }
  const from = (page - 1) * pageSize + 1;
  const to = Math.min(page * pageSize, total);
  return (
    <nav className={styles['pager']} aria-label={t('pager.label')}>
      <Button disabled={page === 1} onClick={go(page - 1)}>
        {t('pager.newer')}
      </Button>
      <Button disabled={to >= total} onClick={go(page + 1)}>
        {t('pager.older')}
      </Button>
      {from <= total ? (
        <span>
          {t('pager.position', { from: number(from), to: number(to), total: number(total) })}
        </span>
      ) : null}
    </nav>
  );
}
