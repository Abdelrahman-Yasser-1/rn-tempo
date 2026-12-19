import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useId, useState } from 'react';

import { setupLink, type Member, type MemberRole, type SetupLink, type TeamApi } from '../api/team';
import { ConfirmDialog } from '../components';
import { useMe, useRole } from '../hooks/team';
import { ErrorNote } from '../ui/bits';

import { OneTimeValue } from './OneTimeValue';
import { SettingRow } from './parts';
import { Skeleton } from '../ui/Skeleton';

const ROLES: readonly MemberRole[] = ['viewer', 'editor', 'admin'];
const ROLE_HELP: Record<MemberRole, string> = {
  viewer: 'Reads everything in this backend, uses Try it and sees the logs.',
  editor: 'Also changes endpoints, data, media, content and app users.',
  admin: 'Also manages members, API keys, settings and backups.',
};

const when = (at: string | null): string => (at === null ? 'Never' : new Date(at).toLocaleString());
const statusOf = (member: Member): string => `${member.disabled ? 'Disabled' : member.invitePending ? 'Invited' : 'Active'}${member.totp ? ', two-step on' : ''}`;
const linkNote = (setup: SetupLink): string => `Send this link to the person yourself. It works once and expires ${new Date(setup.expiresAt).toLocaleString()}. It is shown only now.`;

/**
 * The members of one backend with their roles (S7), the one-time setup links, the two-step reset and Remove, then
 * Invite. Every change goes to the team server at once. An admin cannot change another admin or their own role; only
 * the server owner can, and only the owner gets a new setup link for someone who already chose a password.
 */
export function TeamMembers({ team, backend }: { team: TeamApi; backend: string }) {
  const role = useRole();
  const me = useMe();
  const queryClient = useQueryClient();
  const queryKey = ['team', backend, 'members'];
  const members = useQuery({ queryKey, queryFn: () => team.members(backend) });
  const refresh = async () => {
    await queryClient.invalidateQueries({ queryKey });
    // Removing someone also revokes the API keys they made for this backend.
    await queryClient.invalidateQueries({ queryKey: ['team', backend, 'keys'] });
  };
  const [link, setLink] = useState<{ who: string; setup: SetupLink } | null>(null);
  const [note, setNote] = useState<string | null>(null);
  const [removing, setRemoving] = useState<Member | null>(null);
  const [resetting, setResetting] = useState<Member | null>(null);

  const act = useMutation({
    mutationFn: async ({ run }: { run: () => Promise<unknown>; done: string }) => {
      await run();
    },
    onMutate: () => {
      setNote(null);
    },
    onSuccess: async (_result, { done }) => {
      setNote(done);
      await refresh();
    },
  });
  const newLink = useMutation({
    mutationFn: async (member: Member) => ({ who: member.email, setup: await team.resetLink(backend, member.id) }),
    onSuccess: (made) => {
      setLink(made);
    },
  });
  const mine = me.data?.account.id;
  const owner = role === 'owner';

  return (
    <>
      <SettingRow
        wide
        label="Members"
        help={`Everyone who can open this backend. The server owner opens every backend and is not listed. ${owner ? 'As the server owner you can change anyone here.' : 'You are an admin: only the server owner can change another admin or your own role.'}`}
      >
        <ErrorNote error={members.error ?? act.error ?? newLink.error} />
        {note === null ? null : (
          <p className="settings-note pass" role="status">
            {note}
          </p>
        )}
        {link === null ? null : <OneTimeValue title={`Setup link for ${link.who}`} value={setupLink(window.location.origin, link.setup.token)} note={linkNote(link.setup)} onDone={() => { setLink(null); }} />}
        {members.data === undefined ? (
          members.isError ? null : <Skeleton label="Reading the members" variant="table" />
        ) : members.data.length === 0 ? (
          <p className="settings-note">No members yet. Invite someone below.</p>
        ) : (
          <table className="settings-table" aria-label="Members">
            <thead>
              <tr>
                <th scope="col">Person</th>
                <th scope="col">Role</th>
                <th scope="col">Last sign-in</th>
                <th scope="col">Status</th>
                <th scope="col">
                  <span className="signal-sr-only">Actions</span>
                </th>
              </tr>
            </thead>
            <tbody>
              {members.data.map((member) => {
                const you = member.id === mine;
                const locked = !owner && (member.role === 'admin' || you);
                return (
                  <tr key={member.id}>
                    <td>
                      <div className="settings-person">
                        {member.name}
                        <span>{member.email}</span>
                      </div>
                    </td>
                    <td>
                      <select
                        aria-label={`Role of ${member.email}`}
                        value={member.role}
                        disabled={locked || act.isPending}
                        onChange={(event) => {
                          // Read the value now: the select is controlled and goes back until the list reloads.
                          const chosen = event.target.value as MemberRole;
                          act.mutate({ run: () => team.setRole(backend, member.id, chosen), done: `${member.email} is now ${chosen === 'viewer' ? 'a' : 'an'} ${chosen}.` });
                        }}
                      >
                        {ROLES.map((item) => (
                          <option key={item} value={item}>
                            {item}
                          </option>
                        ))}
                      </select>
                    </td>
                    <td>{when(member.lastLoginAt)}</td>
                    <td>{statusOf(member)}</td>
                    <td>
                      {locked ? (
                        <span className="settings-note">{you ? 'You' : 'Owner only'}</span>
                      ) : (
                        <div className="settings-actions">
                          {owner || member.invitePending ? (
                            <button type="button" className="ghost" aria-label={`New setup link for ${member.email}`} disabled={newLink.isPending} onClick={() => { newLink.mutate(member); }}>
                              New setup link
                            </button>
                          ) : null}
                          <button type="button" className="ghost" aria-label={`Reset two-step sign-in of ${member.email}`} disabled={!member.totp} onClick={() => { setResetting(member); }}>
                            Reset two-step…
                          </button>
                          <button type="button" className="ghost" aria-label={`Remove ${member.email}`} onClick={() => { setRemoving(member); }}>
                            Remove…
                          </button>
                        </div>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        )}
      </SettingRow>
      <InviteRow team={team} backend={backend} onInvited={(made) => { setNote(null); setLink(made); }} />
      <ConfirmDialog
        open={resetting !== null}
        title="Reset two-step sign-in?"
        description={`${resetting?.email ?? ''} is signed out everywhere and signs in with the password only until they set up an authenticator again.`}
        confirmLabel="Reset"
        cancelLabel="Cancel"
        danger
        onCancel={() => { setResetting(null); }}
        onConfirm={() => {
          if (resetting !== null) act.mutate({ run: () => team.resetTotp(backend, resetting.id), done: `Two-step sign-in of ${resetting.email} is off. They were signed out everywhere.` });
          setResetting(null);
        }}
      />
      <ConfirmDialog
        open={removing !== null}
        title="Remove this member?"
        description={`${removing?.email ?? ''} can no longer open this backend, and the API keys they made for it stop working. Their account stays on the server.`}
        confirmLabel="Remove"
        cancelLabel="Cancel"
        danger
        onCancel={() => { setRemoving(null); }}
        onConfirm={() => {
          if (removing !== null) act.mutate({ run: () => team.removeMember(backend, removing.id), done: `${removing.email} was removed from this backend.` });
          setRemoving(null);
        }}
      />
    </>
  );
}

/** Invite: no email is sent. A new person gets a one-time link to pass on; an existing account is added at once. */
function InviteRow({ team, backend, onInvited }: { team: TeamApi; backend: string; onInvited: (link: { who: string; setup: SetupLink } | null) => void }) {
  const queryClient = useQueryClient();
  const [email, setEmail] = useState('');
  const [name, setName] = useState('');
  const [role, setRole] = useState<MemberRole>('viewer');
  const [added, setAdded] = useState<string | null>(null);
  const helpId = useId();
  const invite = useMutation({
    mutationFn: () => team.invite(backend, { email: email.trim(), name: name.trim(), role }),
    onMutate: () => {
      setAdded(null);
    },
    onSuccess: async (made) => {
      onInvited(made.setup === null ? null : { who: made.member.email, setup: made.setup });
      if (made.setup === null) setAdded(`${made.member.email} already had an account and was added as ${made.member.role === 'viewer' ? 'a' : 'an'} ${made.member.role}.`);
      setEmail('');
      setName('');
      await queryClient.invalidateQueries({ queryKey: ['team', backend, 'members'] });
    },
  });
  return (
    <SettingRow label="Invite" help="No email is sent. A new person gets a one-time link, valid 24 hours, that you pass on yourself. Someone with an account on this server is added at once.">
      <form
        className="settings-subform"
        aria-label="Invite"
        onSubmit={(event) => {
          event.preventDefault();
          invite.mutate();
        }}
      >
        <div className="settings-inline">
          <label className="settings-field settings-grow">
            Email
            <input type="email" value={email} autoComplete="off" onChange={(event) => { setEmail(event.target.value); }} />
          </label>
          <label className="settings-field settings-grow">
            Name
            <input value={name} autoComplete="off" onChange={(event) => { setName(event.target.value); }} />
          </label>
          <label className="settings-field">
            Role
            <select value={role} aria-describedby={helpId} onChange={(event) => { setRole(event.target.value as MemberRole); }}>
              {ROLES.map((item) => (
                <option key={item} value={item}>
                  {item}
                </option>
              ))}
            </select>
          </label>
        </div>
        <p id={helpId} className="settings-note">
          {ROLE_HELP[role]}
        </p>
        <div>
          <button type="submit" className="primary" disabled={email.trim() === '' || invite.isPending}>
            Invite
          </button>
        </div>
        <ErrorNote error={invite.error} />
        {added === null ? null : (
          <p className="settings-note pass" role="status">
            {added}
          </p>
        )}
      </form>
    </SettingRow>
  );
}

/**
 * Owner only: every account of the server, to disable one (asks first: signed out everywhere, no sign-in) or enable it
 * again.
 */
export function AllAccounts({ team }: { team: TeamApi }) {
  const queryClient = useQueryClient();
  const accounts = useQuery({ queryKey: ['team', 'accounts'], queryFn: () => team.accounts() });
  const flip = useMutation({
    mutationFn: ({ id, disabled }: { id: number; disabled: boolean }) => team.setDisabled(id, disabled),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['team', 'accounts'] }),
  });
  const [disabling, setDisabling] = useState<{ id: number; email: string } | null>(null);
  return (
    <SettingRow wide label="All accounts" help="Everyone with an account on this server, shown to the server owner only. Disabling an account signs it out everywhere and blocks sign-in until you enable it again.">
      <ErrorNote error={accounts.error ?? flip.error} />
      {accounts.data === undefined ? (
        accounts.isError ? null : <Skeleton label="Reading the accounts" variant="table" />
      ) : (
        <table className="settings-table" aria-label="All accounts">
          <thead>
            <tr>
              <th scope="col">Person</th>
              <th scope="col">Backends</th>
              <th scope="col">Status</th>
              <th scope="col">
                <span className="signal-sr-only">Actions</span>
              </th>
            </tr>
          </thead>
          <tbody>
            {accounts.data.map((account) => (
              <tr key={account.id}>
                <td>
                  <div className="settings-person">
                    {account.name}
                    <span>{account.email}</span>
                  </div>
                </td>
                <td>{account.owner ? 'All (owner)' : account.memberships.map((member) => `${member.backendId} (${member.role})`).join(', ') || 'None'}</td>
                <td>{account.disabled ? 'Disabled' : account.invitePending ? 'Invited' : 'Active'}</td>
                <td>
                  {account.owner ? null : (
                    <button type="button" className="ghost" aria-label={`${account.disabled ? 'Enable' : 'Disable'} ${account.email}`} disabled={flip.isPending} onClick={() => { if (account.disabled) flip.mutate({ id: account.id, disabled: false }); else setDisabling(account); }}>
                      {account.disabled ? 'Enable' : 'Disable…'}
                    </button>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
      <ConfirmDialog
        open={disabling !== null}
        title="Disable this account?"
        description={`${disabling?.email ?? ''} is signed out everywhere and cannot sign in to any backend until you enable the account again.`}
        confirmLabel="Disable"
        cancelLabel="Cancel"
        danger
        onCancel={() => { setDisabling(null); }}
        onConfirm={() => {
          if (disabling !== null) flip.mutate({ id: disabling.id, disabled: true });
          setDisabling(null);
        }}
      />
    </SettingRow>
  );
}
