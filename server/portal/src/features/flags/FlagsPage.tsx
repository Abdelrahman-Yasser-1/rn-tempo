import { flagNameInput } from 'api/contract/admin/app-config.ts';
import { useState, type SubmitEvent } from 'react';
import { useTranslation } from 'react-i18next';

import { useAppConfig } from '../../shared/app-config/app-config.ts';
import { Button } from '../../shared/ui/Button.tsx';
import { TextField } from '../../shared/ui/Field.tsx';
import { textOf } from '../../shared/ui/form.ts';
import { ErrorNotice, Notice, QueryView } from '../../shared/ui/Message.tsx';
import { Page } from '../../shared/ui/Page.tsx';
import { Section } from '../../shared/ui/Section.tsx';
import { Switch } from '../../shared/ui/Switch.tsx';
import { Table } from '../../shared/ui/Table.tsx';
import { UnsavedChanges } from '../../shared/ui/UnsavedChanges.tsx';
import styles from './flags.module.css';
import { applyChanges, useSaveFlags, type FlagChanges, type Flags } from './flags.ts';

const NO_CHANGES: FlagChanges = new Map();

function FlagList({ saved }: { saved: Flags }) {
  const { t } = useTranslation();
  const [changes, setChanges] = useState(NO_CHANGES);
  const [nameError, setNameError] = useState<string>();
  const save = useSaveFlags();
  const flags = applyChanges(saved, changes);

  function change(name: string, value: boolean | null) {
    save.reset();
    setChanges((old) => {
      const next = new Map(old).set(name, value);
      // Back to what is saved: nothing to save any more.
      if ((Object.hasOwn(saved, name) ? saved[name] : null) === value) {
        next.delete(name);
      }
      return next;
    });
  }

  function add(event: SubmitEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    const name = textOf(form)('name').trim();
    if (!flagNameInput.safeParse(name).success) {
      setNameError(t('flags.nameError'));
    } else if (Object.hasOwn(flags, name)) {
      setNameError(t('flags.exists'));
    } else {
      setNameError(undefined);
      change(name, true);
      form.reset();
    }
  }

  const names = Object.keys(flags).sort((one, other) => one.localeCompare(other, 'en'));
  return (
    <>
      <form
        className={styles['list']}
        onSubmit={(event) => {
          event.preventDefault();
          save.mutate(changes, {
            onSuccess: () => {
              setChanges(NO_CHANGES);
            },
          });
        }}
      >
        {names.length === 0 ? (
          <p>{t('flags.empty')}</p>
        ) : (
          <Table
            label={t('flags.title')}
            columns={[t('flags.name'), t('flags.value'), t('admins.actions')]}
          >
            {names.map((name) => (
              <tr key={name}>
                <td>
                  <bdi className={styles['name']}>{name}</bdi>
                </td>
                <td>
                  <Switch
                    name={name}
                    label={t(flags[name] ? 'common.on' : 'common.off')}
                    isOn={flags[name] ?? false}
                    onChange={(isOn) => {
                      change(name, isOn);
                    }}
                  />
                </td>
                <td>
                  <Button
                    aria-label={t('flags.remove', { name })}
                    onClick={() => {
                      change(name, null);
                    }}
                  >
                    {t('flags.removeShort')}
                  </Button>
                </td>
              </tr>
            ))}
          </Table>
        )}
        <ErrorNotice error={save.error} />
        {save.isSuccess ? <Notice tone="success">{t('flags.saved')}</Notice> : null}
        {changes.size > 0 ? (
          <UnsavedChanges
            isSaving={save.isPending}
            onDiscard={() => {
              save.reset();
              setChanges(NO_CHANGES);
            }}
          />
        ) : null}
      </form>
      <Section title={t('flags.add')}>
        <form className={styles['add']} onSubmit={add} noValidate>
          <TextField
            label={t('flags.addName')}
            hint={t('flags.addHint')}
            error={nameError}
            name="name"
            dir="ltr"
            autoComplete="off"
            autoCapitalize="none"
            spellCheck={false}
            maxLength={64}
          />
          <Button type="submit">{t('flags.addButton')}</Button>
        </form>
      </Section>
    </>
  );
}

export function FlagsPage() {
  const { t } = useTranslation();
  const config = useAppConfig();
  return (
    <Page title={t('flags.title')} lead={t('flags.lead')}>
      <QueryView query={config}>{({ flags }) => <FlagList saved={flags} />}</QueryView>
    </Page>
  );
}
