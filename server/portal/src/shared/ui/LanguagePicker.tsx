import { LOCALES, type Locale } from 'api/contract/content.ts';
import { useTranslation } from 'react-i18next';

import { useFormat } from '../i18n/format.ts';
import { Choices } from './Choices.tsx';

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
  const stateOf = (locale: Locale) => {
    if (refused.has(locale)) {
      return t('common.languageRefused');
    }
    return isFilled(locale) ? undefined : t('common.languageEmpty');
  };
  return (
    <Choices
      label={t('common.language')}
      options={LOCALES.map((locale) => [
        locale,
        <>
          {languageName(locale)} <small>{stateOf(locale)}</small>
        </>,
      ])}
      chosen={chosen}
      onChoose={onChoose}
    />
  );
}
