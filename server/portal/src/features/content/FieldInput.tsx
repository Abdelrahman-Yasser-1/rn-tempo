import type { Field } from 'api/contract/admin/content-types.ts';
import type { Locale } from 'api/contract/content.ts';
import { useTranslation } from 'react-i18next';

import { directionOf } from '../../shared/i18n/format.ts';
import { SelectField, TextArea, TextField } from '../../shared/ui/Field.tsx';
import { PictureInput } from './PictureInput.tsx';
import { BASE, pictureOf, textOfValue, valueOf, type Value, type Values } from './values.ts';

type Props = {
  field: Field;
  values: Values;
  locale: Locale;
  isRefused: boolean;
  onChange: (value: Value) => void;
};

const TEXT_FIELDS = {
  text: { type: 'text' },
  // Not `url`: the browser would refuse `mailto:` addresses that are fine for the app.
  link: { type: 'text', dir: 'ltr', inputMode: 'url' },
  date: { type: 'date' },
} as const;

export function FieldInput({ field, values, locale, isRefused, onChange }: Props) {
  const { t } = useTranslation();
  const { kind, label } = field;
  const value = valueOf(values, locale, field.name);
  const isBorrowed =
    value === null && locale !== BASE && valueOf(values, BASE, field.name) !== null;
  const needed = field.required && locale === BASE ? t('content.needed') : undefined;
  const hint = isBorrowed ? t('content.asInEnglish') : needed;
  const error = isRefused ? t(`content.refused.${kind}`) : undefined;

  if (kind === 'image') {
    const shared = { label, hint, error, locale, onChange };
    return <PictureInput {...shared} value={pictureOf(value)} />;
  }
  if (kind === 'boolean' || kind === 'select') {
    const options =
      kind === 'select'
        ? (field.options ?? []).map((option) => [option, option] as const)
        : ([
            ['true', t('common.yes')],
            ['false', t('common.no')],
          ] as const);
    const chosen = typeof value === 'boolean' ? String(value) : textOfValue(value);
    return (
      <SelectField
        label={label}
        hint={hint}
        error={error}
        value={chosen}
        onChange={({ target }) => {
          onChange(kind === 'boolean' && target.value ? target.value === 'true' : target.value);
        }}
      >
        <option value="">{t(isBorrowed ? 'content.likeEnglish' : 'content.notSet')}</option>
        {options.map(([key, text]) => (
          <option key={key} value={key}>
            {text}
          </option>
        ))}
      </SelectField>
    );
  }
  const shared = {
    label,
    hint: hint ?? (kind === 'markdown' ? t('content.markdownHint') : undefined),
    error,
    lang: locale,
    dir: directionOf(locale),
    value: textOfValue(value),
    onChange: ({ target }: { target: { value: string } }) => {
      onChange(target.value);
    },
  };
  return kind === 'markdown' ? (
    <TextArea {...shared} rows={10} maxLength={50_000} />
  ) : (
    <TextField {...shared} maxLength={500} {...TEXT_FIELDS[kind]} />
  );
}
