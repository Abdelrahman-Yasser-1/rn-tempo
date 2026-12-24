import { useTranslation } from 'react-i18next';

import { changeLanguage, LANGUAGES, type Language } from './i18n.ts';
import styles from './LanguageSelect.module.css';

/** Each language in its own words, so that everybody finds theirs. */
export function LanguageSelect() {
  const { t, i18n } = useTranslation();
  return (
    <label className={styles['label']}>
      {t('common.language')}
      <select
        className={styles['select']}
        value={i18n.language}
        onChange={({ target }) => {
          changeLanguage(target.value as Language);
        }}
      >
        {Object.entries(LANGUAGES).map(([code, name]) => (
          <option key={code} value={code}>
            {name}
          </option>
        ))}
      </select>
    </label>
  );
}
