import type { Field } from 'api/contract/admin/content-types.ts';
import { LOCALES, type Locale } from 'api/contract/content.ts';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';

import { ApiError } from '../../shared/api/request.ts';
import { LanguagePicker } from '../../shared/ui/LanguagePicker.tsx';
import { Conflict, ErrorNotice, Notice } from '../../shared/ui/Message.tsx';
import { Section } from '../../shared/ui/Section.tsx';
import { UnsavedChanges } from '../../shared/ui/UnsavedChanges.tsx';
import { useMay } from '../session/session.ts';
import { useChangeEntry, type Entry } from './content.ts';
import styles from './content.module.css';
import { EntryActions } from './EntryActions.tsx';
import { EntryState } from './EntryState.tsx';
import { FieldInput } from './FieldInput.tsx';
import { History } from './History.tsx';
import { Preview } from './Preview.tsx';
import { BASE, isSame, isTranslated, withValue, type Value, type Values } from './values.ts';

/** What is typed and not saved, and the version it started from. */
type Edit = { base: Entry; values: Values };

const DONE = {
  save: 'content.savedDone',
  publish: 'content.publishedDone',
  restore: 'content.restoredDone',
  unpublish: 'content.unpublishedDone',
} as const;

export function EntryEditor({ entry, fields }: { entry: Entry; fields: readonly Field[] }) {
  const { t } = useTranslation();
  const mayWrite = useMay()('content:write');
  const change = useChangeEntry(entry.id);
  const [locale, setLocale] = useState<Locale>(BASE);
  // A newer version may arrive while somebody types. Their text stays on the version it started from,
  // and the API then refuses to save it over the newer one.
  const [edit, setEdit] = useState<Edit>();
  const { base, values } = edit ?? { base: entry, values: entry.values };

  const isSaving = change.isPending && change.variables.action === 'save';
  const saveError = change.variables?.action === 'save' ? change.error : null;
  const isConflict = saveError instanceof ApiError && saveError.status === 409;
  const refused = new Set(saveError instanceof ApiError ? saveError.fields : []);
  const refusedLocales = new Set(
    LOCALES.filter((one) => fields.some(({ name }) => refused.has(`values.${one}.${name}`))),
  );

  function set(name: string, value: Value) {
    if (!change.isPending) {
      change.reset();
    }
    const next = withValue(values, locale, name, value);
    setEdit(isSame(fields, next, base.values) ? undefined : { base, values: next });
  }

  function save() {
    change.mutate(
      { action: 'save', version: base.version, values },
      {
        onSuccess: () => {
          setEdit(undefined);
        },
      },
    );
  }

  const drop = () => {
    change.reset();
    setEdit(undefined);
  };

  return (
    <>
      <EntryState entry={entry} />
      {mayWrite ? (
        <EntryActions entry={entry} fields={fields} change={change} isEditing={Boolean(edit)} />
      ) : null}
      {change.isSuccess ? <Notice tone="success">{t(DONE[change.variables.action])}</Notice> : null}
      <LanguagePicker
        chosen={locale}
        isFilled={(one) => isTranslated(values, one)}
        refused={refusedLocales}
        onChoose={setLocale}
      />
      <div className={styles['editor']}>
        <form
          className={styles['form']}
          noValidate
          onSubmit={(event) => {
            event.preventDefault();
            save();
          }}
        >
          <Section title={t('content.texts')}>
            <fieldset className={styles['fields']} disabled={!mayWrite || isSaving}>
              {fields.map((field) => (
                <FieldInput
                  // Its own input for each language: undo and the chosen file belong to one of them.
                  key={`${locale}.${field.name}`}
                  field={field}
                  values={values}
                  locale={locale}
                  isRefused={refused.has(`values.${locale}.${field.name}`)}
                  onChange={(value) => {
                    set(field.name, value);
                  }}
                />
              ))}
            </fieldset>
          </Section>
          {isConflict ? <Conflict onLoad={drop} /> : <ErrorNotice error={saveError} />}
          {edit ? <UnsavedChanges isSaving={isSaving} onDiscard={drop} /> : null}
        </form>
        <div className={styles['preview']}>
          <Section title={t('content.preview')}>
            <Preview type={entry.type} fields={fields} values={values} locale={locale} />
          </Section>
        </div>
      </div>
      <History
        entry={entry}
        fields={fields}
        locale={locale}
        change={change}
        mayRestore={mayWrite && !edit}
      />
    </>
  );
}
