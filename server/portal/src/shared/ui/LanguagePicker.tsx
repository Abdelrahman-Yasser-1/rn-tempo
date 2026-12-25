import { LOCALES, type Locale } from 'api/contract/content.ts';
import { useId } from 'react';
import { useTranslation } from 'react-i18next';

import { useFormat } from '../i18n/format.ts';
import styles from './ui.module.css';

type Props = {
  chosen: Locale;
  isFilled: (locale: Locale) => boolean;
  /** The languages with a field that was refused. */
  refused: ReadonlySet<Locale>;
  onChoose: (locale: Locale) => void;
};

/** Chooses one of the app's languages to write in, and says which ones are still empty. */
export function LanguagePicker({ chosen, isFilled, refused, onChoose }: Props) {
  const { t } = useTranslation();
  const { languageName } = useFormat();
  const id = useId();
  const stateOf = (locale: Locale) => {
    if (refused.has(locale)) {
      return t('common.languageRefused');
    }
    return isFilled(locale) ? undefined : t('common.languageEmpty');
  };
  return (
    <fieldset className={styles['languages']}>
      <legend className={styles['label']}>{t('common.language')}</legend>
      {LOCALES.map((locale) => (
        <label key={locale} className={styles['language']}>
          <input
            type="radio"
            name={id}
            checked={locale === chosen}
            onChange={() => {
              onChoose(locale);
            }}
          />
          <span>
            {languageName(locale)} <small>{stateOf(locale)}</small>
          </span>
        </label>
      ))}
    </fieldset>
  );
}
