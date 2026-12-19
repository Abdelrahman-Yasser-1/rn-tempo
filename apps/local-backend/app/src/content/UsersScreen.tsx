import { useMutation } from '@tanstack/react-query';
import { useEffect, useState } from 'react';

import { adminSend } from '../api/client';
import { useApi } from '../api/context';
import { atLeast } from '../api/team';
import type { AppUser, Session, UsersPage } from '../api/types';
import { ConfirmDialog, ContextMenu, menuPosition, StatusChip, useToast, type MenuItem, type MenuPosition } from '../components';
import { Tip } from '../guide/Tip';
import { useAdminQuery, useRefresh } from '../hooks/lb';
import { useRole, Write } from '../hooks/team';
import { errorMessage } from '../lib/errors';
import { ErrorNote } from '../ui/bits';
import { AddUserDialog, IssueTokenDialog, ResetPasswordDialog } from './UserDialogs';
import { clock, day, expiresIn, fullName, lifeLeft, lifetime, maskToken, usersSummary, type IssuedToken } from './users';
import { Skeleton } from '../ui/Skeleton';

const LIMIT = 100;
/** A change that asks first: each one signs the user out, and a delete cannot be taken back. */
type Pending = Readonly<{ kind: 'signout' | 'delete' | 'disable'; user: AppUser }> | Readonly<{ kind: 'session'; session: Session }>;
type Menu = Readonly<{ user: AppUser; position: MenuPosition }>;

/** Ticks every fifteen seconds so "expires in" and the token's bar move on. */
function useNow(): number {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const timer = setInterval(() => { setNow(Date.now()); }, 15_000);
    return () => { clearInterval(timer); };
  }, []);
  return now;
}

const ASK: Record<Pending['kind'], { title: string; confirm: string }> = {
  signout: { title: 'Sign out everywhere?', confirm: 'Sign out everywhere' },
  delete: { title: 'Delete this user?', confirm: 'Delete user' },
  disable: { title: 'Disable this user?', confirm: 'Disable user' },
  session: { title: 'Sign out this session?', confirm: 'Sign out' },
};
function askText(pending: Pending): string {
  if (pending.kind === 'session') return `${pending.session.username} is signed out on the device that started this session. Its refresh token stops working, and the app must log in again there.`;
  const name = pending.user.username;
  if (pending.kind === 'signout') return `${name} is signed out on every device. Their tokens stop working right away, and they must log in again.`;
  if (pending.kind === 'delete') return `${name} and their sign-ins are deleted for good. Records that belong to them stay.`;
  return `${name} can no longer log in and is signed out everywhere. You can enable them again later.`;
}

/** The token just issued: hidden in the middle until shown, with Copy and the time it has left. */
function TokenCard({ issued, now, onHide }: Readonly<{ issued: IssuedToken; now: number; onHide: () => void }>) {
  const [shown, setShown] = useState(false);
  const [copy, setCopy] = useState<'idle' | 'done' | 'failed'>('idle');
  const expiresAt = issued.issuedAt + issued.expiresInMins * 60_000;
  const onCopy = () => {
    navigator.clipboard.writeText(issued.token).then(
      () => { setCopy('done'); },
      () => { setCopy('failed'); setShown(true); },
    );
  };
  return (
    <section className="users-token" aria-labelledby="users-token-title">
      <div className="users-token-head">
        <h4 id="users-token-title">{`Token issued for ${issued.username}`}</h4>
        <button type="button" className="ghost users-token-hide" aria-label="Hide the token" onClick={onHide}>×</button>
      </div>
      <div className="users-secret">
        <code aria-label={shown ? 'Token' : 'Token, hidden'}>{shown ? issued.token : maskToken(issued.token)}</code>
        <button type="button" className="ghost" aria-pressed={shown} onClick={() => { setShown(!shown); }}>{shown ? 'Hide' : 'Show'}</button>
        <button type="button" className="ghost" onClick={onCopy}>{copy === 'done' ? 'Copied' : 'Copy token'}</button>
      </div>
      <div className="users-track" aria-hidden="true"><i style={{ width: `${String(Math.round(lifeLeft(issued, now) * 100))}%` }} /></div>
      <div className="users-times">
        <span>{`issued ${clock(issued.issuedAt)}`}</span>
        <span>{`${expiresAt <= now ? 'expired' : 'expires'} ${clock(expiresAt)} · ${lifetime(issued.expiresInMins)}`}</span>
      </div>
      {copy === 'failed' ? <p className="error users-token-note" role="alert">The clipboard refused the token. Select it above and copy it from there.</p> : null}
      {copy === 'done' ? <p className="users-token-note" role="status">Copied the token.</p> : null}
      <p className="muted users-token-note">{`Shown once. Copy it now: the backend keeps no copy. It stops working when it expires, or when ${issued.username} is signed out everywhere.`}</p>
    </section>
  );
}

/**
 * D5: the backend's app users, Issue token through the admin issue-token route, and the sessions signed in now. Add
 * user, Reset password, Disable, Sign out everywhere and Delete come from the earlier Users screen; the ones that sign
 * someone out or delete ask first.
 */
export function UsersScreen({ backend }: Readonly<{ backend: string }>) {
  const api = useApi();
  const refresh = useRefresh(backend);
  const canWrite = atLeast(useRole(), 'editor');
  const { addToast } = useToast();
  const now = useNow();
  const [q, setQ] = useState('');
  const [adding, setAdding] = useState(false);
  const [issuing, setIssuing] = useState(false);
  const [resetting, setResetting] = useState<AppUser | null>(null);
  const [pending, setPending] = useState<Pending | null>(null);
  const [menu, setMenu] = useState<Menu | null>(null);
  const [issued, setIssued] = useState<IssuedToken | null>(null);
  const [problem, setProblem] = useState<string | null>(null);
  const users = useAdminQuery<UsersPage>(backend, `/users?limit=${String(LIMIT)}${q === '' ? '' : `&q=${encodeURIComponent(q)}`}`);
  const sessions = useAdminQuery<{ sessions: Session[] }>(backend, '/sessions', { refetchInterval: 15_000 });
  const list = users.data?.users ?? [];
  const active = sessions.data?.sessions ?? [];

  const issue = useMutation({
    mutationFn: (user: AppUser) => adminSend<{ accessToken: string; expiresInMins: number }>(api, backend, 'POST', `/users/${String(user.id)}/token`),
    onMutate: () => { setProblem(null); },
    onSuccess: (answer, user) => {
      setIssuing(false);
      setIssued({ userId: user.id, username: user.username, token: answer.accessToken, issuedAt: Date.now(), expiresInMins: answer.expiresInMins });
    },
    onError: (failure, user) => { if (!issuing) setProblem(`No token was issued for ${user.username}: ${errorMessage(failure)}`); },
  });
  const act = useMutation({
    mutationFn: async (item: Pending): Promise<string> => {
      if (item.kind === 'session') {
        await adminSend(api, backend, 'DELETE', `/sessions/${String(item.session.id)}`);
        return `Signed out a session of ${item.session.username}.`;
      }
      const { user } = item;
      const path = `/users/${String(user.id)}`;
      if (item.kind === 'signout') {
        const answer = await adminSend<{ revoked: number }>(api, backend, 'POST', `${path}/revoke`);
        return `Signed ${user.username} out of ${String(answer.revoked)} ${answer.revoked === 1 ? 'session' : 'sessions'}. Their tokens stopped working.`;
      }
      if (item.kind === 'delete') {
        await adminSend(api, backend, 'DELETE', path);
        return `Deleted ${user.username}.`;
      }
      await adminSend(api, backend, 'POST', `${path}/${user.disabled ? 'enable' : 'disable'}`);
      return user.disabled ? `${user.username} can log in again.` : `Disabled ${user.username} and signed them out.`;
    },
    onMutate: () => { setProblem(null); },
    onSuccess: async (message, item) => {
      setPending(null);
      addToast({ message });
      // A token stops working when its user is signed out, disabled or deleted, so its card goes too.
      const stops = item.kind === 'signout' || item.kind === 'delete' || (item.kind === 'disable' && !item.user.disabled);
      if (stops && issued?.userId === item.user.id) setIssued(null);
      await refresh();
    },
    onError: (failure) => { setPending(null); setProblem(errorMessage(failure)); },
  });

  /** Undo of Add user: the new user is deleted again. */
  const undoAdd = (user: AppUser) => {
    adminSend(api, backend, 'DELETE', `/users/${String(user.id)}`)
      .then(() => refresh())
      .catch((failure: unknown) => { setProblem(`${user.username} was not removed: ${errorMessage(failure)}`); });
  };
  const userItems = (user: AppUser): MenuItem[] => [
    { id: 'token', label: 'Issue token', onSelect: () => { issue.mutate(user); }, ...(user.disabled ? { disabledReason: 'A disabled user cannot sign in. Enable them first.' } : {}) },
    { id: 'password', label: 'Reset password…', onSelect: () => { setResetting(user); } },
    user.disabled
      ? { id: 'enable', label: 'Enable', onSelect: () => { act.mutate({ kind: 'disable', user }); } }
      : { id: 'disable', label: 'Disable…', onSelect: () => { setPending({ kind: 'disable', user }); } },
    { id: 'signout', label: 'Sign out everywhere…', onSelect: () => { setPending({ kind: 'signout', user }); } },
    { id: 'delete', label: 'Delete…', danger: true, onSelect: () => { setPending({ kind: 'delete', user }); } },
  ];
  const openMenu = (user: AppUser, position: MenuPosition) => { if (canWrite) setMenu({ user, position }); };
  const more = users.data !== undefined && users.data.total > list.length;

  return (
    <section className="content-table users-screen" aria-labelledby="users-title">
      <header className="content-head">
        <div>
          <h2 id="users-title">Users and tokens</h2>
          <p className="content-sub">{usersSummary(users.data === undefined || q !== '' ? undefined : users.data.total, sessions.data?.sessions.length)}</p>
        </div>
        <div className="content-actions">
          <Write><button type="button" className="ghost" onClick={() => { setAdding(true); }}>Add user</button></Write>
          <Write><button type="button" className="primary" onClick={() => { issue.reset(); setIssuing(true); }}>Issue token</button></Write>
        </div>
      </header>
      <Tip id="content-users" screen="data">App users are the people your app signs in as, not team members (those are in Settings, Team). A token issued here signs requests in as one of them.</Tip>
      {problem === null ? null : <p className="error content-line" role="alert">{problem}</p>}
      <ErrorNote error={users.error ?? sessions.error} />
      <div className="users-body">
        <div className="users-col">
          <div className="users-col-head">
            <h3 className="users-label" id="users-app-users">App users</h3>
            <label className="grow">
              <span className="sr-only">Search app users</span>
              <input type="search" placeholder="Search username, email or name" value={q} onChange={(event) => { setQ(event.target.value); }} />
            </label>
          </div>
          {users.data === undefined ? (
            users.isError ? null : <Skeleton label="Reading the users" variant="list" />
          ) : list.length === 0 ? (
            <p className="content-empty">{q === '' ? 'No app users yet. Choose Add user, or let your app register one.' : 'No user matches that search.'}</p>
          ) : (
            <div className="users-table-scroll" data-scroll-x>
            <table className="users-table" aria-labelledby="users-app-users">
              <thead>
                <tr>
                  <th scope="col">Username</th>
                  <th scope="col">Email</th>
                  <th scope="col">Name</th>
                  <th scope="col">Status</th>
                  <th scope="col">Added</th>
                  {canWrite ? <th scope="col"><span className="sr-only">Actions</span></th> : null}
                </tr>
              </thead>
              <tbody>
                {list.map((user) => (
                  <tr key={user.id} className={issued?.userId === user.id ? 'on' : undefined} onContextMenu={(event) => { if (!canWrite) return; event.preventDefault(); openMenu(user, { x: event.clientX, y: event.clientY }); }}>
                    <td className="k">{user.username}</td>
                    <td className="v">{user.email}</td>
                    <td>{fullName(user)}</td>
                    <td>{user.disabled ? <StatusChip tone="neutral" icon="○" text="Disabled" /> : <StatusChip tone="ok" icon="●" text="Active" />}</td>
                    <td className="v">{day(user.createdAt)}</td>
                    {canWrite ? (
                      <td className="users-act">
                        <button type="button" className="ghost" aria-haspopup="menu" aria-label={`Actions for ${user.username}`} onClick={(event) => { openMenu(user, menuPosition(event.currentTarget)); }}>•••</button>
                      </td>
                    ) : null}
                  </tr>
                ))}
              </tbody>
            </table>
            </div>
          )}
          {more ? <p className="muted users-more">{`Showing ${String(list.length)} of ${String(users.data.total)}. Search to find the others.`}</p> : null}
        </div>
        <div className="users-col">
          <h3 className="users-label" id="users-signed-in">Signed in now</h3>
          {sessions.data === undefined ? (
            sessions.isError ? null : <Skeleton label="Reading the sessions" variant="table" />
          ) : active.length === 0 ? (
            <p className="muted users-none">Nobody is signed in. A session starts when your app logs in.</p>
          ) : (
            <ul className="users-sessions" aria-labelledby="users-signed-in">
              {active.map((session) => (
                <li key={session.id} className="users-session">
                  <span className="users-dot" aria-hidden="true" />
                  <div className="users-session-text">
                    <div className="users-session-name">{session.username}</div>
                    <div className="muted">{`since ${day(session.createdAt)} ${clock(Date.parse(session.createdAt))} · ${expiresIn(Date.parse(session.expiresAt), now)}`}</div>
                  </div>
                  <Write>
                    <button type="button" className="ghost" aria-label={`Sign out ${session.username}, session ${String(session.id)}`} onClick={() => { setPending({ kind: 'session', session }); }}>Sign out</button>
                  </Write>
                </li>
              ))}
            </ul>
          )}
          {issued === null ? null : <TokenCard key={`${String(issued.userId)}:${String(issued.issuedAt)}`} issued={issued} now={now} onHide={() => { setIssued(null); }} />}
        </div>
      </div>

      <ContextMenu label={menu === null ? 'User actions' : `Actions for ${menu.user.username}`} position={menu?.position ?? null} items={menu === null ? [] : userItems(menu.user)} onClose={() => { setMenu(null); }} />
      <ConfirmDialog
        open={pending !== null}
        title={pending === null ? '' : ASK[pending.kind].title}
        description={pending === null ? '' : askText(pending)}
        confirmLabel={pending === null ? '' : ASK[pending.kind].confirm}
        cancelLabel="Cancel"
        danger
        onCancel={() => { if (!act.isPending) setPending(null); }}
        onConfirm={() => { if (pending !== null && !act.isPending) act.mutate(pending); }}
      />
      {adding ? (
        <AddUserDialog
          backend={backend}
          onClose={() => { setAdding(false); }}
          onAdded={(user) => {
            setAdding(false);
            addToast({ message: `Added ${user.username}.`, undo: { label: 'Undo', onClick: () => { undoAdd(user); } } });
            void refresh();
          }}
        />
      ) : null}
      {resetting === null ? null : (
        <ResetPasswordDialog
          backend={backend}
          user={resetting}
          onClose={() => { setResetting(null); }}
          onDone={() => {
            addToast({ message: `Reset the password of ${resetting.username} and signed them out.` });
            if (issued?.userId === resetting.id) setIssued(null);
            setResetting(null);
            void refresh();
          }}
        />
      )}
      {issuing ? (
        <IssueTokenDialog users={list} initial={issued?.userId ?? null} busy={issue.isPending} error={issue.error} onClose={() => { setIssuing(false); }} onIssue={(user) => { issue.mutate(user); }} />
      ) : null}
    </section>
  );
}
