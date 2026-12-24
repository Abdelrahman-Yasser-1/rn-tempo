import { useTranslation } from 'react-i18next';

import { isVersion } from './settings.ts';
import styles from './release-line.module.css';

type Props = { name: string; minimum: string; isClosed: boolean };

/**
 * What a phone does at its next start, by its version: the same rule as `versionGate.ts` in the app. The
 * minimum wins over maintenance.
 */
export function ReleaseLine({ name, minimum, isClosed }: Props) {
  const { t } = useTranslation();
  const isKnown = isVersion(minimum);
  const blocksNobody = minimum === '0.0.0';
  // Isolated, or the numbers would change places in an Arabic sentence.
  const version = `\u2068${minimum}\u2069`;
  return (
    <div className={styles['row']}>
      <strong>{name}</strong>
      {isKnown ? (
        <ol className={styles['line']}>
          {blocksNobody ? null : (
            <li className={styles['blocked']}>
              <span>{t('settings.lineOlder', { version })}</span>
              <strong>{t('settings.lineBlocked')}</strong>
            </li>
          )}
          <li className={styles[isClosed ? 'closed' : 'opens']}>
            <span>
              {blocksNobody ? t('settings.lineAll') : t('settings.lineSupported', { version })}
            </span>
            <strong>{t(isClosed ? 'settings.lineMaintenance' : 'settings.lineOpens')}</strong>
          </li>
        </ol>
      ) : (
        <p className={styles['unknown']}>{t('settings.lineUnknown')}</p>
      )}
    </div>
  );
}
