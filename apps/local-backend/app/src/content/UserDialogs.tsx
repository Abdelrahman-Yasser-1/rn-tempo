import { useMutation } from '@tanstack/react-query';
import { useState, type ChangeEvent } from 'react';

import { adminSend } from '../api/client';
import { useApi } from '../api/context';
import type { AppUser } from '../api/types';
import { errorMessage } from '../lib/errors';
import { ErrorNote } from '../ui/bits';
import { Modal } from '../ui/Modal';

/** Add user: a username and a password, and the optional email and names the engine keeps. */
export function AddUserDialog({ backend, onClose, onAdded }: Readonly<{ backend: string; onClose: () => void; onAdded: (user: AppUser) => void }>) {
  const api = useApi();
  const [form, setForm] = useState({ username: '', password: '', email: '', firstName: '', lastName: '' });
  const set = (key: keyof typeof form) => (event: ChangeEvent<HTMLInputElement>) => {
    setForm((current) => ({ ...current, [key]: event.target.value }));
  };
  const save = useMutation({
    mutationFn: () => adminSend<AppUser>(api, backend, 'POST', '/users', Object.fromEntries(Object.entries(form).filter(([, value]) => value.trim() !== ''))),
    onSuccess: onAdded,
  });
  return (
    <Modal title="Add a user" onClose={onClose}>
      <form className="stack" onSubmit={(event) => { event.preventDefault(); save.mutate(); }}>
        <label>
          Username
          <input value={form.username} onChange={set('username')} autoComplete="off" />
        </label>
        <label>
          Password
          <input type="password" value={form.password} onChange={set('password')} autoComplete="new-password" />
        </label>
        <label>
          Email (optional)
          <input type="email" value={form.email} onChange={set('email')} autoComplete="off" />
        </label>
        <div className="row">
          <label className="grow">
            First name (optional)
            <input value={form.firstName} onChange={set('firstName')} />
          </label>
          <label className="grow">
            Last name (optional)
            <input value={form.lastName} onChange={set('lastName')} />
          </label>
        </div>
        <ErrorNote error={save.error === null ? null : errorMessage(save.error)} />
        <div className="row end">
          <button type="button" onClick={onClose}>Cancel</button>
          <button type="submit" className="primary" disabled={form.username.trim() === '' || form.password === '' || save.isPending}>Add user</button>
        </div>
      </form>
    </Modal>
  );
}

/** Reset password: the user is signed out everywhere and logs in with the new one. */
export function ResetPasswordDialog({ backend, user, onClose, onDone }: Readonly<{ backend: string; user: AppUser; onClose: () => void; onDone: () => void }>) {
  const api = useApi();
  const [password, setPassword] = useState('');
  const save = useMutation({ mutationFn: () => adminSend(api, backend, 'POST', `/users/${String(user.id)}/password`, { password }), onSuccess: onDone });
  return (
    <Modal title={`Reset the password of ${user.username}`} onClose={onClose}>
      <form className="stack" onSubmit={(event) => { event.preventDefault(); save.mutate(); }}>
        <label>
          New password
          <input type="password" value={password} autoComplete="new-password" onChange={(event) => { setPassword(event.target.value); }} />
        </label>
        <p className="muted">{`${user.username} is signed out everywhere and logs in with the new password.`}</p>
        <ErrorNote error={save.error === null ? null : errorMessage(save.error)} />
        <div className="row end">
          <button type="button" onClick={onClose}>Cancel</button>
          <button type="submit" className="primary" disabled={password === '' || save.isPending}>Reset password</button>
        </div>
      </form>
    </Modal>
  );
}

/**
 * Issue token: picks the app user the token signs in as. The engine's admin issue-token route gives an access token
 * that lasts as long as the backend's access token lifetime; it takes no lifetime of its own.
 */
export function IssueTokenDialog({ users, initial, busy, error, onClose, onIssue }: Readonly<{ users: readonly AppUser[]; initial: number | null; busy: boolean; error: unknown; onClose: () => void; onIssue: (user: AppUser) => void }>) {
  const usable = users.filter((user) => !user.disabled);
  const [picked, setPicked] = useState<number | null>(usable.some((user) => user.id === initial) ? initial : (usable[0]?.id ?? null));
  const user = usable.find((item) => item.id === picked);
  return (
    <Modal title="Issue a token" onClose={onClose}>
      <form className="stack" onSubmit={(event) => { event.preventDefault(); if (user !== undefined) onIssue(user); }}>
        {usable.length === 0 ? (
          <p className="muted">There is no app user who can sign in. Add a user, or enable one, first.</p>
        ) : (
          <label>
            Sign in as
            <select value={picked ?? ''} onChange={(event) => { setPicked(Number(event.target.value)); }}>
              {usable.map((item) => <option key={item.id} value={item.id}>{item.email === '' ? item.username : `${item.username} (${item.email})`}</option>)}
            </select>
          </label>
        )}
        <p className="muted">The token signs requests in as this user, like one from your app&apos;s login. It lasts as long as the access token lifetime in Settings, Sign-in and OAuth, and it is shown once.</p>
        <ErrorNote error={error === null || error === undefined ? null : errorMessage(error)} />
        <div className="row end">
          <button type="button" onClick={onClose}>Cancel</button>
          <button type="submit" className="primary" disabled={user === undefined || busy}>Issue token</button>
        </div>
      </form>
    </Modal>
  );
}
