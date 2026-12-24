import { slugInput } from 'api/contract/admin/content.ts';
import { useState, type SubmitEvent } from 'react';
import { useTranslation } from 'react-i18next';
import { Link, useNavigate, useSearchParams } from 'react-router';

import { ApiError } from '../../shared/api/request.ts';
import { useFormat } from '../../shared/i18n/format.ts';
import { Button } from '../../shared/ui/Button.tsx';
import { SelectField, TextField } from '../../shared/ui/Field.tsx';
import { textOf } from '../../shared/ui/form.ts';
import { ErrorNotice, QueryView } from '../../shared/ui/Message.tsx';
import { Page } from '../../shared/ui/Page.tsx';
import { Pager, usePage } from '../../shared/ui/Pager.tsx';
import { Section } from '../../shared/ui/Section.tsx';
import { Table } from '../../shared/ui/Table.tsx';
import { useMay } from '../session/session.ts';
import { useAddEntry, useContentTypes, useEntries, type ContentType } from './content.ts';
import styles from './content.module.css';
import { typeLabel } from './values.ts';

function TypeOptions({ types }: { types: readonly ContentType[] }) {
  return types.map(({ name }) => (
    <option key={name} value={name}>
      {typeLabel(name)}
    </option>
  ));
}

function EntryList({ type }: { type: string }) {
  const { t } = useTranslation();
  const { moment } = useFormat();
  const entries = useEntries(type, usePage());
  return (
    <QueryView query={entries}>
      {({ items, total, pageSize }) =>
        total === 0 ? (
          <p>{t('content.none')}</p>
        ) : (
          <>
            <Table
              label={t('content.title')}
              columns={[
                t('content.entryTitle'),
                t('content.type'),
                t('common.status'),
                t('content.savedAt'),
              ]}
            >
              {items.map((entry) => (
                <tr key={entry.id}>
                  <td>
                    <Link to={`/content/${entry.id}`}>
                      <bdi>{entry.title}</bdi>
                    </Link>
                  </td>
                  <td>
                    <bdi>{typeLabel(entry.type)}</bdi>
                  </td>
                  <td>
                    {t(`content.state.${entry.state}`)}
                    {entry.hasChanges ? ` (${t('content.changed')})` : ''}
                  </td>
                  <td>{moment(entry.savedAt)}</td>
                </tr>
              ))}
            </Table>
            <Pager total={total} pageSize={pageSize} />
          </>
        )
      }
    </QueryView>
  );
}

function NewEntry({ types }: { types: readonly ContentType[] }) {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const add = useAddEntry();
  const [isWrong, setIsWrong] = useState(false);
  const isTaken = add.error instanceof ApiError && add.error.status === 409;

  function submit(event: SubmitEvent<HTMLFormElement>) {
    event.preventDefault();
    const text = textOf(event.currentTarget);
    const slug = text('slug').trim();
    add.reset();
    const isValid = slugInput.safeParse(slug).success;
    setIsWrong(!isValid);
    if (isValid) {
      add.mutate(
        { type: text('type'), slug },
        { onSuccess: ({ id }) => void navigate(`/content/${id}`) },
      );
    }
  }

  const slugError = isWrong ? t('content.slugError') : undefined;
  return (
    <Section title={t('content.add')}>
      <form className={styles['add']} onSubmit={submit} noValidate>
        <SelectField label={t('content.type')} name="type">
          <TypeOptions types={types} />
        </SelectField>
        <TextField
          label={t('content.slug')}
          hint={t('content.slugHint')}
          error={isTaken ? t('content.slugTaken') : slugError}
          name="slug"
          dir="ltr"
          autoComplete="off"
          autoCapitalize="none"
          spellCheck={false}
          maxLength={100}
        />
        <Button type="submit" look="primary" disabled={add.isPending}>
          {t('content.addButton')}
        </Button>
      </form>
      <ErrorNotice error={isTaken ? null : add.error} />
    </Section>
  );
}

export function ContentPage() {
  const { t } = useTranslation();
  const mayWrite = useMay()('content:write');
  const types = useContentTypes();
  const [params, setParams] = useSearchParams();
  const type = params.get('type') ?? '';
  return (
    <Page title={t('content.title')} lead={t('content.lead')}>
      <QueryView query={types}>
        {({ items }) => (
          <>
            <div className={styles['filter']}>
              <SelectField
                label={t('content.filter')}
                value={type}
                onChange={({ target }) => {
                  setParams(target.value ? { type: target.value } : {});
                }}
              >
                <option value="">{t('content.everyType')}</option>
                <TypeOptions types={items} />
              </SelectField>
            </div>
            <EntryList type={type} />
            {mayWrite ? <NewEntry types={items} /> : null}
          </>
        )}
      </QueryView>
    </Page>
  );
}
