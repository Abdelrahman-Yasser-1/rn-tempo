import { DEFAULT_LOCALE, type Locale } from 'api/contract/content.ts';
import { useTranslation } from 'react-i18next';

import { directionOf } from '../../shared/i18n/format.ts';
import styles from './notifications.module.css';
import { textIn, type Texts } from './notifications.ts';

/** One line of the list in the app, in one language. */
export function Preview({ texts, locale }: { texts: Texts; locale: Locale }) {
  const { t } = useTranslation();
  const text = textIn(texts, locale);
  if (!text) {
    return <p>{t('notifications.previewEmpty')}</p>;
  }
  const isBorrowed = !texts[locale];
  const shown = isBorrowed ? DEFAULT_LOCALE : locale;
  return (
    <>
      <div className={styles['phone']} lang={shown} dir={directionOf(shown)}>
        <span className={styles['unread']} />
        <div>
          <h3>{text.title}</h3>
          <p>{text.body}</p>
        </div>
      </div>
      {isBorrowed ? <p className={styles['note']}>{t('notifications.borrowed')}</p> : null}
    </>
  );
}
