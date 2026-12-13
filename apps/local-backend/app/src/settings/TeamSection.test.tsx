import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';

import { WEB_CAPABILITIES } from '../api/client';
import type { Me, Member, MemberRole, Role, TeamApi } from '../api/team';
import { RoleProvider } from '../hooks/team';
import { makeApi, renderWithApi, RUNNING } from '../test/fakeApi';

import { TeamSection } from './TeamSection';

/** Plain made-up values, never real secrets. */
const SETUP_TOKEN = 'test.setup.token.for.nia';
const NEW_KEY = 'tlb_test.key.shown.once';
const RESET_TOKEN = 'test.reset.token.for.p2';

const CI_KEY = { id: 1, name: 'CI', scope: 'read-definition' as const, prefix: 'tlb_abcd', createdBy: 'me@example.com', createdAt: '2026-12-01T00:00:00Z', lastUsedAt: null, revokedAt: null };

const account = (over: Partial<Me['account']> = {}): Me['account'] => ({ id: 1, email: 'me@example.com', name: 'Me', owner: false, disabled: false, totp: false, recoveryCodesLeft: 0, invitePending: false, createdAt: '2026-01-01T00:00:00Z', lastLoginAt: null, ...over });
const member = (id: number, role: MemberRole, over: Partial<Member> = {}): Member => ({ ...account({ id, email: `p${String(id)}@example.com`, name: `Person ${String(id)}` }), role, ...over });

function makeTeam(over: Partial<TeamApi> = {}, me: Me = { publicOrigin: null, account: account(), memberships: [{ backendId: RUNNING.path, role: 'admin' }] }): TeamApi {
  const unused = () => Promise.reject(new Error('Not used here.'));
  return {
    me: vi.fn(() => Promise.resolve(me)),
    changePassword: vi.fn(unused),
    totpSetup: vi.fn(unused),
    totpEnable: vi.fn(unused),
    totpDisable: vi.fn(unused),
    newRecoveryCodes: vi.fn(unused),
    members: vi.fn(() => Promise.resolve([member(1, 'admin'), member(2, 'editor', { totp: true, lastLoginAt: '2026-12-12T09:30:00Z' }), member(3, 'admin'), member(4, 'viewer', { invitePending: true })])),
    invite: vi.fn(() => Promise.resolve({ member: member(9, 'viewer', { email: 'new@example.com', invitePending: true }), setup: { token: SETUP_TOKEN, expiresAt: '2026-12-14T10:00:00Z' } })),
    setRole: vi.fn(() => Promise.resolve()),
    removeMember: vi.fn(() => Promise.resolve()),
    resetTotp: vi.fn(() => Promise.resolve()),
    resetLink: vi.fn(() => Promise.resolve({ token: RESET_TOKEN, expiresAt: '2026-12-14T10:00:00Z' })),
    accounts: vi.fn(() => Promise.resolve([{ ...account({ owner: true }), memberships: [] }, { ...account({ id: 2, email: 'p2@example.com', name: 'Person 2' }), memberships: [{ backendId: RUNNING.path, role: 'editor' as const }] }, { ...account({ id: 5, email: 'gone@example.com', name: 'Gone', disabled: true }), memberships: [] }])),
    setDisabled: vi.fn(() => Promise.resolve()),
    apiKeys: vi.fn(() => Promise.resolve([])),
    createApiKey: vi.fn(() => Promise.resolve({ key: NEW_KEY, record: { ...CI_KEY, id: 7 } })),
    revokeApiKey: vi.fn(() => Promise.resolve()),
    audit: vi.fn(() => Promise.resolve({ entries: [], total: 0 })),
    ...over,
  };
}

function renderTeam(team: TeamApi, role: Role = 'admin') {
  renderWithApi(
    <RoleProvider role={role}>
      <TeamSection backend={RUNNING} />
    </RoleProvider>,
    makeApi({ capabilities: WEB_CAPABILITIES, team }),
  );
}

const members = () => screen.findByRole('table', { name: 'Members' });
const row = (table: HTMLElement, email: string) => within(table).getByText(email).closest('tr') as HTMLElement;

describe('Team: members, roles and the two-step reset (T17.D4, S7)', () => {
  it('AC-D4-50: lists each member with role, last sign-in and status, and says team changes save at once', async () => {
    renderTeam(makeTeam());
    const table = await members();
    expect(within(row(table, 'p2@example.com')).getByLabelText('Role of p2@example.com')).toHaveValue('editor');
    expect(row(table, 'p2@example.com')).toHaveTextContent('Active, two-step on');
    expect(row(table, 'p2@example.com')).toHaveTextContent(new Date('2026-12-12T09:30:00Z').toLocaleString());
    expect(row(table, 'p4@example.com')).toHaveTextContent('Never');
    expect(row(table, 'p4@example.com')).toHaveTextContent('Invited');
    expect(screen.getByText(/Team changes save at once on the team server/)).toBeInTheDocument();
  });

  it('AC-D4-51: changes a role at once, and keeps an admin from changing another admin or their own role', async () => {
    const team = makeTeam();
    renderTeam(team);
    const table = await members();
    await userEvent.selectOptions(within(table).getByLabelText('Role of p2@example.com'), 'viewer');
    await waitFor(() => {
      expect(team.setRole).toHaveBeenCalledWith(RUNNING.path, 2, 'viewer');
    });
    expect(await screen.findByRole('status')).toHaveTextContent('p2@example.com is now a viewer.');
    expect(within(table).getByLabelText('Role of p3@example.com')).toBeDisabled();
    expect(row(table, 'p3@example.com')).toHaveTextContent('Owner only');
    expect(within(table).queryByRole('button', { name: 'Remove p3@example.com' })).toBeNull();
    await waitFor(() => {
      expect(within(table).getByLabelText('Role of p1@example.com')).toBeDisabled();
    });
    expect(row(table, 'p1@example.com')).toHaveTextContent('You');
  });

  it('AC-D4-52: resets two-step sign-in only after asking, and only for someone who has it on', async () => {
    const team = makeTeam();
    renderTeam(team);
    const table = await members();
    expect(within(table).getByRole('button', { name: 'Reset two-step sign-in of p4@example.com' })).toBeDisabled();
    await userEvent.click(within(table).getByRole('button', { name: 'Reset two-step sign-in of p2@example.com' }));
    const dialog = screen.getByRole('alertdialog', { name: 'Reset two-step sign-in?' });
    expect(dialog).toHaveTextContent('p2@example.com is signed out everywhere');
    await userEvent.click(within(dialog).getByRole('button', { name: 'Cancel' }));
    expect(team.resetTotp).not.toHaveBeenCalled();
    await userEvent.click(within(table).getByRole('button', { name: 'Reset two-step sign-in of p2@example.com' }));
    await userEvent.click(within(screen.getByRole('alertdialog', { name: 'Reset two-step sign-in?' })).getByRole('button', { name: 'Reset' }));
    await waitFor(() => {
      expect(team.resetTotp).toHaveBeenCalledWith(RUNNING.path, 2);
    });
    expect(await screen.findByRole('status')).toHaveTextContent('Two-step sign-in of p2@example.com is off.');
  });

  it('AC-D4-53: removes a member only after asking, and says their API keys stop working', async () => {
    const team = makeTeam();
    renderTeam(team);
    const table = await members();
    await userEvent.click(within(table).getByRole('button', { name: 'Remove p2@example.com' }));
    const dialog = screen.getByRole('alertdialog', { name: 'Remove this member?' });
    expect(dialog).toHaveTextContent('the API keys they made for it stop working');
    expect(team.removeMember).not.toHaveBeenCalled();
    await userEvent.click(within(dialog).getByRole('button', { name: 'Remove' }));
    await waitFor(() => {
      expect(team.removeMember).toHaveBeenCalledWith(RUNNING.path, 2);
    });
  });

  it('AC-D4-54: invites someone and shows the one-time setup link once, with the token after a #', async () => {
    const team = makeTeam();
    renderTeam(team);
    const form = await screen.findByRole('form', { name: 'Invite' });
    expect(form).toHaveTextContent('Reads everything in this backend');
    await userEvent.type(within(form).getByLabelText('Email'), 'new@example.com');
    await userEvent.type(within(form).getByLabelText('Name'), 'Nia');
    await userEvent.selectOptions(within(form).getByLabelText('Role'), 'editor');
    expect(form).toHaveTextContent('Also changes endpoints, data, media');
    await userEvent.click(within(form).getByRole('button', { name: 'Invite' }));
    await waitFor(() => {
      expect(team.invite).toHaveBeenCalledWith(RUNNING.path, { email: 'new@example.com', name: 'Nia', role: 'editor' });
    });
    const link = await screen.findByRole('group', { name: 'Setup link for new@example.com' });
    expect(within(link).getByText(`${window.location.origin}/#setup=${SETUP_TOKEN}`)).toBeInTheDocument();
    expect(link).toHaveTextContent('It is shown only now.');
    expect(within(form).getByLabelText('Email')).toHaveValue('');
    await userEvent.click(within(link).getByRole('button', { name: 'I copied it' }));
    expect(screen.queryByText(/#setup=/)).toBeNull();
  });

  it('AC-D4-55: adds someone who already has an account at once, without a link', async () => {
    const team = makeTeam({ invite: vi.fn(() => Promise.resolve({ member: member(2, 'editor'), setup: null })) });
    renderTeam(team);
    const form = await screen.findByRole('form', { name: 'Invite' });
    await userEvent.type(within(form).getByLabelText('Email'), 'p2@example.com');
    await userEvent.click(within(form).getByRole('button', { name: 'Invite' }));
    expect(await within(form).findByRole('status')).toHaveTextContent('p2@example.com already had an account and was added as an editor.');
    expect(screen.queryByRole('group', { name: /^Setup link/ })).toBeNull();
  });

  it('AC-D4-56: gives an admin a new setup link only for an unused invitation, and the owner one for anyone', async () => {
    const team = makeTeam();
    renderTeam(team);
    const table = await members();
    expect(within(table).queryByRole('button', { name: 'New setup link for p2@example.com' })).toBeNull();
    await userEvent.click(within(table).getByRole('button', { name: 'New setup link for p4@example.com' }));
    await waitFor(() => {
      expect(team.resetLink).toHaveBeenCalledWith(RUNNING.path, 4);
    });
    expect(await screen.findByRole('group', { name: 'Setup link for p4@example.com' })).toHaveTextContent(`#setup=${RESET_TOKEN}`);
  });

  it('AC-D4-57: shows the owner every account, disables one after asking and enables one at once; an admin sees none', async () => {
    const team = makeTeam({}, { publicOrigin: null, account: account({ owner: true }), memberships: [] });
    renderTeam(team, 'owner');
    const table = await members();
    expect(within(table).getByLabelText('Role of p3@example.com')).toBeEnabled();
    expect(within(table).getByRole('button', { name: 'New setup link for p2@example.com' })).toBeInTheDocument();
    const all = await screen.findByRole('table', { name: 'All accounts' });
    expect(row(all, 'p2@example.com')).toHaveTextContent(`${RUNNING.path} (editor)`);
    expect(row(all, 'me@example.com')).toHaveTextContent('All (owner)');
    await userEvent.click(within(all).getByRole('button', { name: 'Disable p2@example.com' }));
    expect(team.setDisabled).not.toHaveBeenCalled();
    await userEvent.click(within(screen.getByRole('alertdialog', { name: 'Disable this account?' })).getByRole('button', { name: 'Disable' }));
    await waitFor(() => {
      expect(team.setDisabled).toHaveBeenCalledWith(2, true);
    });
    await userEvent.click(within(all).getByRole('button', { name: 'Enable gone@example.com' }));
    await waitFor(() => {
      expect(team.setDisabled).toHaveBeenCalledWith(5, false);
    });
  });

  it('AC-D4-58: shows an admin no list of all accounts', async () => {
    const team = makeTeam();
    renderTeam(team);
    await members();
    expect(screen.queryByRole('table', { name: 'All accounts' })).toBeNull();
    expect(team.accounts).not.toHaveBeenCalled();
  });
});

describe('Team: API keys (T17.D4, S7)', () => {
  const keys = [CI_KEY, { ...CI_KEY, id: 2, name: 'old-bot', scope: 'admin' as const, prefix: 'tlb_wxyz', lastUsedAt: '2026-12-10T08:00:00Z', revokedAt: '2026-12-11T08:00:00Z' }];

  it('AC-D4-59: lists each key by name, scope and the start of the key, never the whole key', async () => {
    renderTeam(makeTeam({ apiKeys: vi.fn(() => Promise.resolve(keys)) }));
    const table = await screen.findByRole('table', { name: 'API keys' });
    expect(row(table, 'CI')).toHaveTextContent('read-definition');
    expect(row(table, 'CI')).toHaveTextContent('tlb_abcd…');
    expect(row(table, 'CI')).toHaveTextContent('Never');
    expect(row(table, 'old-bot')).toHaveTextContent('Revoked');
    expect(within(table).queryByRole('button', { name: 'Revoke old-bot' })).toBeNull();
  });

  it('AC-D4-60: creates a key with a scope and shows it once, until I copied it', async () => {
    const team = makeTeam({ apiKeys: vi.fn(() => Promise.resolve(keys)) });
    renderTeam(team);
    const form = await screen.findByRole('form', { name: 'New API key' });
    expect(within(form).getByRole('button', { name: 'Create key' })).toBeDisabled();
    await userEvent.type(within(form).getByLabelText('Key name'), 'deploy');
    await userEvent.selectOptions(within(form).getByLabelText('Scope'), 'sessions');
    expect(form).toHaveTextContent('Starts CI sessions');
    await userEvent.click(within(form).getByRole('button', { name: 'Create key' }));
    await waitFor(() => {
      expect(team.createApiKey).toHaveBeenCalledWith(RUNNING.path, { name: 'deploy', scope: 'sessions' });
    });
    const shown = await screen.findByRole('group', { name: 'New API key' });
    expect(within(shown).getByText(NEW_KEY)).toBeInTheDocument();
    expect(shown).toHaveTextContent('cannot be shown again');
    expect(within(form).getByLabelText('Key name')).toHaveValue('');
    await userEvent.click(within(shown).getByRole('button', { name: 'I copied it' }));
    expect(screen.queryByText(NEW_KEY)).toBeNull();
  });

  it('AC-D4-61: revokes a key only after asking', async () => {
    const team = makeTeam({ apiKeys: vi.fn(() => Promise.resolve(keys)) });
    renderTeam(team);
    const table = await screen.findByRole('table', { name: 'API keys' });
    await userEvent.click(within(table).getByRole('button', { name: 'Revoke CI' }));
    const dialog = screen.getByRole('alertdialog', { name: 'Revoke this key?' });
    expect(dialog).toHaveTextContent('Anything that uses CI stops working right away. This cannot be undone.');
    await userEvent.click(within(dialog).getByRole('button', { name: 'Cancel' }));
    expect(team.revokeApiKey).not.toHaveBeenCalled();
    await userEvent.click(within(table).getByRole('button', { name: 'Revoke CI' }));
    await userEvent.click(within(screen.getByRole('alertdialog', { name: 'Revoke this key?' })).getByRole('button', { name: 'Revoke' }));
    await waitFor(() => {
      expect(team.revokeApiKey).toHaveBeenCalledWith(RUNNING.path, 1);
    });
  });
});
