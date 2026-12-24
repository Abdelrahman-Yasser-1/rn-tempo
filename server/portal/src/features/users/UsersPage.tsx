import type { SubmitEvent } from 'react';
import { useTranslation } from 'react-i18next';
import { Link, useSearchParams } from 'react-router';

import { useFormat } from '../../shared/i18n/format.ts';
import { Button } from '../../shared/ui/Button.tsx';
import { TextField } from '../../shared/ui/Field.tsx';
import { textOf } from '../../shared/ui/form.ts';
import { QueryView } from '../../shared/ui/Message.tsx';
import { Page } from '../../shared/ui/Page.tsx';
import { Pager, usePage } from '../../shared/ui/Pager.tsx';
import { Table } from '../../shared/ui/Table.tsx';
import { useUsers } from './users.ts';
import styles from './users.module.css';

export function UsersPage() {
  const { t } = useTranslation();
  const { day } = useFormat();
  const [params, setParams] = useSearchParams();
  const search = params.get('search') ?? '';
  const users = useUsers(search, usePage());

  function find(event: SubmitEvent<HTMLFormElement>) {
    event.preventDefault();
    const text = textOf(event.currentTarget)('search').trim();
    setParams(text ? { search: text } : {});
  }

  return (
    <Page title={t('users.title')} lead={t('users.lead')}>
      <form className={styles['search']} role="search" onSubmit={find}>
        <TextField
          key={search}
          label={t('users.search')}
          name="search"
          type="search"
          defaultValue={search}
          maxLength={100}
        />
        <Button type="submit">{t('users.find')}</Button>
      </form>
      <QueryView query={users}>
        {({ items, total, pageSize }) =>
          total === 0 ? (
            <p>{search ? t('users.none', { search }) : t('users.empty')}</p>
          ) : (
            <>
              <Table
                label={t('users.title')}
                columns={[
                  t('users.name'),
                  t('users.username'),
                  t('users.email'),
                  t('users.joined'),
                  t('common.status'),
                ]}
              >
                {items.map((user) => (
                  <tr key={user.id}>
                    <td>
                      <Link to={`/users/${user.id}`}>
                        {`${user.firstName} ${user.lastName}`.trim() || user.username}
                      </Link>
                    </td>
                    <td>
                      <bdi>{user.username}</bdi>
                    </td>
                    <td>
                      <bdi>{user.email}</bdi>
                    </td>
                    <td>{day(user.createdAt)}</td>
                    <td>
                      {user.disabled
                        ? t('users.disabled')
                        : t(user.emailVerified ? 'users.active' : 'users.unverified')}
                    </td>
                  </tr>
                ))}
              </Table>
              <Pager total={total} pageSize={pageSize} />
            </>
          )
        }
      </QueryView>
    </Page>
  );
}
