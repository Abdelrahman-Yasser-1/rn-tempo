import { useRef, useState, type SubmitEvent } from 'react';
import { useTranslation } from 'react-i18next';

import { Button } from '../../shared/ui/Button.tsx';
import { TextField } from '../../shared/ui/Field.tsx';
import { textOf } from '../../shared/ui/form.ts';
import { QueryView } from '../../shared/ui/Message.tsx';
import { useUsers } from '../users/users.ts';
import styles from './notifications.module.css';

export type Person = Readonly<{ id: number; name: string; email: string }>;

function Found({ search, onChoose }: { search: string; onChoose: (person: Person) => void }) {
  const { t } = useTranslation();
  return (
    <QueryView query={useUsers(search, 1)}>
      {({ items, total }) =>
        total === 0 ? (
          <p>{t('users.none', { search })}</p>
        ) : (
          <>
            <ul className={styles['people']}>
              {items.map(({ id, email, username, firstName, lastName }) => {
                const name = `${firstName} ${lastName}`.trim() || username;
                return (
                  <li key={id}>
                    <button
                      type="button"
                      className={styles['person']}
                      onClick={() => {
                        onChoose({ id, name, email });
                      }}
                    >
                      <bdi>{name}</bdi> <bdi className={styles['note']}>{email}</bdi>
                    </button>
                  </li>
                );
              })}
            </ul>
            {total > items.length ? <p>{t('notifications.moreFound')}</p> : null}
          </>
        )
      }
    </QueryView>
  );
}

type Props = {
  person: Person | undefined;
  error: string | undefined;
  onChoose: (person: Person | undefined) => void;
};

/** A form of its own, so it must stand outside the form of the notification. */
export function PersonPicker({ person, error, onChoose }: Props) {
  const { t } = useTranslation();
  const [search, setSearch] = useState('');
  const group = useRef<HTMLDivElement>(null);

  // The button that was pressed goes away. Without this, the keyboard starts again at the top.
  function choose(next: Person | undefined) {
    onChoose(next);
    group.current?.focus();
  }

  function find(event: SubmitEvent<HTMLFormElement>) {
    event.preventDefault();
    setSearch(textOf(event.currentTarget)('search').trim());
  }

  return (
    <div
      ref={group}
      role="group"
      aria-label={t('notifications.onePerson')}
      tabIndex={-1}
      className={styles['picker']}
    >
      {person ? (
        <div className={styles['chosen']}>
          <p>
            <strong>
              <bdi>{person.name}</bdi>
            </strong>{' '}
            <bdi className={styles['note']}>{person.email}</bdi>
          </p>
          <Button
            onClick={() => {
              choose(undefined);
            }}
          >
            {t('notifications.chooseOther')}
          </Button>
        </div>
      ) : (
        <>
          <form className={styles['search']} role="search" onSubmit={find}>
            <TextField
              label={t('users.search')}
              error={error}
              name="search"
              type="search"
              maxLength={100}
              defaultValue={search}
            />
            <Button type="submit">{t('users.find')}</Button>
          </form>
          {search ? <Found search={search} onChoose={choose} /> : null}
        </>
      )}
    </div>
  );
}
