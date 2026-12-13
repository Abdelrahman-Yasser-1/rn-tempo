import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { WEB_CAPABILITIES, type WebSession } from '../api/client';
import type { Me, Member, MemberRole, TeamApi } from '../api/team';
import { BRAND } from '../brand';
import { makeApi, renderWithApi } from '../test/fakeApi';

import { Profile } from './Profile';
import { WebGate } from './WebGate';

const account = (over: Partial<Me['account']> = {}): Me['account'] => ({ id: 1, email: 'me@example.com', name: 'Me', owner: false, disabled: false, totp: false, recoveryCodesLeft: 0, invitePending: false, createdAt: '2026-01-01T00:00:00Z', lastLoginAt: null, ...over });
const member = (id: number, role: MemberRole, over: Partial<Member> = {}): Member => ({ ...account({ id, email: `p${String(id)}@example.com`, name: `Person ${String(id)}` }), role, ...over });

function makeTeam(over: Partial<TeamApi> = {}, me: Me = { publicOrigin: null, account: account(), memberships: [{ backendId: 'shop', role: 'viewer' }] }): TeamApi {
  return {
    me: vi.fn(() => Promise.resolve(me)),
    changePassword: vi.fn(() => Promise.resolve()),
    totpSetup: vi.fn(() => Promise.resolve({ secret: 'JBSWY3DPEHPK3PXP', uri: `otpauth://totp/${BRAND.product.shortName}:me@example.com?secret=JBSWY3DPEHPK3PXP` })),
    totpEnable: vi.fn(() => Promise.resolve(Array.from({ length: 10 }, (_v, i) => `code${String(i)}-aaaaa`))),
    totpDisable: vi.fn(() => Promise.resolve()),
    newRecoveryCodes: vi.fn(() => Promise.resolve([])),
    members: vi.fn(() => Promise.resolve([member(2, 'editor'), member(3, 'admin')])),
    invite: vi.fn(() => Promise.resolve({ member: member(9, 'viewer'), setup: { token: 'T'.repeat(43), expiresAt: '2026-11-20T10:00:00Z' } })),
    setRole: vi.fn(() => Promise.resolve()),
    removeMember: vi.fn(() => Promise.resolve()),
    resetTotp: vi.fn(() => Promise.resolve()),
    resetLink: vi.fn(() => Promise.resolve({ token: 'R'.repeat(43), expiresAt: '2026-11-20T10:00:00Z' })),
    accounts: vi.fn(() => Promise.resolve([])),
    setDisabled: vi.fn(() => Promise.resolve()),
    apiKeys: vi.fn(() => Promise.resolve([])),
    createApiKey: vi.fn(() => Promise.resolve({ key: `tlb_${'K'.repeat(43)}`, record: { id: 1, name: 'CI', scope: 'read-definition' as const, prefix: 'tlb_KKKKKKKK', createdBy: 'me', createdAt: '2026-01-01T00:00:00Z', lastUsedAt: null, revokedAt: null } })),
    revokeApiKey: vi.fn(() => Promise.resolve()),
    audit: vi.fn(() => Promise.resolve({ entries: [], total: 0 })),
    ...over,
  };
}

const teamApi = (team: TeamApi) => makeApi({ capabilities: WEB_CAPABILITIES, team });

afterEach(() => {
  window.location.hash = '';
});

describe('team server: your account (AC-LP-2)', () => {
  it('AC-LP-2 sets up two-step sign-in with a QR code, a confirming code and ten recovery codes', async () => {
    const team = makeTeam();
    renderWithApi(<Profile onClose={vi.fn()} />, teamApi(team));
    const section = await screen.findByRole('region', { name: 'Two-step sign-in' });
    await userEvent.click(within(section).getByRole('button', { name: 'Set up' }));
    expect(await within(section).findByRole('img', { name: 'QR code for the authenticator app' })).toBeInTheDocument();
    expect(within(section).getByText('JBSWY3DPEHPK3PXP')).toBeInTheDocument();
    const turnOn = within(section).getByRole('button', { name: 'Turn on' });
    expect(turnOn).toBeDisabled();
    await userEvent.type(within(section).getByLabelText('Code from the app'), '123456');
    await userEvent.click(turnOn);
    await waitFor(() => {
      expect(team.totpEnable).toHaveBeenCalledWith('123456');
    });
    const codes = await screen.findByRole('region', { name: 'Recovery codes' });
    expect(within(codes).getAllByRole('listitem')).toHaveLength(10);
    expect(within(codes).getByText(/shown only now/)).toBeInTheDocument();
  });

  it('AC-LP-2 changes the password only when the new one is long enough and repeated', async () => {
    const team = makeTeam();
    renderWithApi(<Profile onClose={vi.fn()} />, teamApi(team));
    const form = await screen.findByRole('form', { name: 'Change password' });
    const submit = within(form).getByRole('button', { name: 'Change password' });
    await userEvent.type(within(form).getByLabelText('Current password'), 'old password');
    await userEvent.type(within(form).getByLabelText('New password'), 'short');
    expect(submit).toBeDisabled();
    await userEvent.clear(within(form).getByLabelText('New password'));
    await userEvent.type(within(form).getByLabelText('New password'), 'a much longer one');
    await userEvent.type(within(form).getByLabelText('Repeat the new password'), 'a much longer one');
    await userEvent.click(submit);
    await waitFor(() => {
      expect(team.changePassword).toHaveBeenCalledWith('old password', 'a much longer one');
    });
  });

  it('AC-LP-2 turns two-step sign-in off only with the password', async () => {
    const team = makeTeam({}, { publicOrigin: null, account: account({ totp: true, recoveryCodesLeft: 7 }), memberships: [] });
    renderWithApi(<Profile onClose={vi.fn()} />, teamApi(team));
    const section = await screen.findByRole('region', { name: 'Two-step sign-in' });
    expect(await within(section).findByText(/7 recovery codes left/)).toBeInTheDocument();
    const off = within(section).getByRole('button', { name: 'Turn off' });
    expect(off).toBeDisabled();
    await userEvent.type(within(section).getByLabelText(/Your password/), 'secret password');
    await userEvent.click(off);
    await waitFor(() => {
      expect(team.totpDisable).toHaveBeenCalledWith('secret password');
    });
  });
});

describe('team server: signing in (AC-LP-2)', () => {
  const session = (over: Partial<WebSession> = {}): WebSession => ({
    check: vi.fn(() => Promise.resolve(false)),
    login: vi.fn(() => Promise.resolve()),
    logout: vi.fn(() => Promise.resolve()),
    onExpired: vi.fn(() => () => undefined),
    mode: () => 'password',
    loginPassword: vi.fn(() => Promise.resolve('signedIn' as const)),
    setup: vi.fn(() => Promise.resolve()),
    ...over,
  });

  it('AC-LP-2 asks for email and password, then for the authenticator code when the server says so', async () => {
    const loginPassword = vi.fn().mockResolvedValueOnce('totp').mockResolvedValueOnce('signedIn');
    render(
      <WebGate session={session({ loginPassword })}>
        <p>inside</p>
      </WebGate>,
    );
    await userEvent.type(await screen.findByLabelText('Email'), 'me@example.com');
    await userEvent.type(screen.getByLabelText('Password'), 'a long password');
    await userEvent.click(screen.getByRole('button', { name: 'Sign in' }));
    await userEvent.type(await screen.findByLabelText(/Authenticator code or recovery code/), '123456');
    await userEvent.click(screen.getByRole('button', { name: 'Sign in' }));
    expect(await screen.findByText('inside')).toBeInTheDocument();
    expect(loginPassword).toHaveBeenNthCalledWith(1, { email: 'me@example.com', password: 'a long password' });
    expect(loginPassword).toHaveBeenNthCalledWith(2, { email: 'me@example.com', password: 'a long password', code: '123456' });
  });

  it('AC-LP-2 shows the password form for an invitation link, sends the token from the # and then asks to sign in', async () => {
    const token = 'S'.repeat(43);
    window.location.hash = `#setup=${token}`;
    const setup = vi.fn(() => Promise.resolve());
    render(
      <WebGate session={session({ setup })}>
        <p>inside</p>
      </WebGate>,
    );
    const field = await screen.findByLabelText('New password');
    const submit = screen.getByRole('button', { name: 'Set password' });
    await userEvent.type(field, 'a long password');
    await userEvent.type(screen.getByLabelText('Repeat the password'), 'different long one');
    expect(screen.getByText('The two passwords differ.')).toBeInTheDocument();
    expect(submit).toBeDisabled();
    await userEvent.clear(screen.getByLabelText('Repeat the password'));
    await userEvent.type(screen.getByLabelText('Repeat the password'), 'a long password');
    await userEvent.click(submit);
    await waitFor(() => {
      expect(setup).toHaveBeenCalledWith(token, 'a long password');
    });
    expect(await screen.findByText('Your password is set. Sign in.')).toBeInTheDocument();
    expect(window.location.hash).toBe('');
  });

  it('AC-LP-2 keeps the one-time code form for the local web mode', async () => {
    render(
      <WebGate session={session({ mode: () => 'code' })}>
        <p>inside</p>
      </WebGate>,
    );
    expect(await screen.findByLabelText('Login code')).toBeInTheDocument();
  });
});
