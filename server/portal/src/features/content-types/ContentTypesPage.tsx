import { typeNameInput } from 'api/contract/admin/content-types.ts';
import { useState, type SubmitEvent } from 'react';
import { useTranslation } from 'react-i18next';
import { Link, useNavigate } from 'react-router';

import { ApiError } from '../../shared/api/request.ts';
import { useFormat } from '../../shared/i18n/format.ts';
import { Button } from '../../shared/ui/Button.tsx';
import { TextField } from '../../shared/ui/Field.tsx';
import { textOf } from '../../shared/ui/form.ts';
import { ErrorNotice, QueryView } from '../../shared/ui/Message.tsx';
import { Page } from '../../shared/ui/Page.tsx';
import { Section } from '../../shared/ui/Section.tsx';
import { Table } from '../../shared/ui/Table.tsx';
import { useContentTypes } from '../content/content.ts';
import { typeLabel } from '../content/values.ts';
import { useAddType } from './content-types.ts';
import styles from './content-types.module.css';

function NewType() {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const add = useAddType();
  const [isWrong, setIsWrong] = useState(false);
  const isTaken = add.error instanceof ApiError && add.error.status === 409;

  function submit(event: SubmitEvent<HTMLFormElement>) {
    event.preventDefault();
    const name = textOf(event.currentTarget)('name').trim();
    add.reset();
    const isValid = typeNameInput.safeParse(name).success;
    setIsWrong(!isValid);
    if (isValid) {
      add.mutate(name, { onSuccess: () => void navigate(`/content-types/${name}`) });
    }
  }

  const nameError = isWrong ? t('types.nameError') : undefined;
  return (
    <Section title={t('types.add')}>
      <form className={styles['add']} onSubmit={submit} noValidate>
        <TextField
          label={t('types.name')}
          hint={t('types.nameHint')}
          error={isTaken ? t('types.nameTaken') : nameError}
          name="name"
          dir="ltr"
          autoComplete="off"
          autoCapitalize="none"
          spellCheck={false}
          maxLength={50}
        />
        <Button type="submit" look="primary" disabled={add.isPending}>
          {t('types.addButton')}
        </Button>
      </form>
      <ErrorNotice error={isTaken ? null : add.error} />
    </Section>
  );
}

export function ContentTypesPage() {
  const { t } = useTranslation();
  const { number } = useFormat();
  const types = useContentTypes();
  return (
    <Page title={t('types.title')} lead={t('types.lead')}>
      <QueryView query={types}>
        {({ items }) => (
          <Table
            label={t('types.title')}
            columns={[t('types.name'), t('types.fields'), t('types.entries')]}
          >
            {items.map(({ name, fields, entries }) => (
              <tr key={name}>
                <td>
                  <Link to={`/content-types/${name}`}>
                    <bdi>{typeLabel(name)}</bdi>
                  </Link>
                </td>
                <td>
                  <bdi>{fields.map(({ label }) => label).join(', ')}</bdi>
                </td>
                <td>{number(entries)}</td>
              </tr>
            ))}
          </Table>
        )}
      </QueryView>
      <NewType />
    </Page>
  );
}
