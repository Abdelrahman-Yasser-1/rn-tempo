import { LOCALES, type Locale } from 'api/contract/content.ts';
import { useId } from 'react';
import { useTranslation } from 'react-i18next';

import { useFormat } from '../../shared/i18n/format.ts';
import uiStyles from '../../shared/ui/ui.module.css';
import styles from './content.module.css';
import { isTranslated, type Values } from './values.ts';

type Props = {
  values: Values;
  chosen: Locale;
  /** The languages with a field that the API refused. */
  refused: ReadonlySet<Locale>;
  onChoose: (locale: Locale) => void;
};

export function LanguagePicker({ values, chosen, refused, onChoose }: Props) {
  const { t } = useTranslation();
  const { languageName } = useFormat();
  const id = useId();
  const stateOf = (locale: Locale) => {
    if (refused.has(locale)) {
      return t('content.languageRefused');
    }
    return isTranslated(values, locale) ? undefined : t('content.languageEmpty');
  };
  return (
    <fieldset className={styles['languages']}>
      <legend className={uiStyles['label']}>{t('content.language')}</legend>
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
