import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import { beforeEach, expect, it } from 'vitest';

import type { ActiveShare, ShareStatus } from '../api/admin-api.gen';
import type { HttpRequest } from '../api/types';
import { readUsage } from '../guide/usage';
import { adminRoutes, makeApi, renderWithApi, RUNNING, STOPPED } from '../test/fakeApi';
import { ConnectSheet } from '../yard/ConnectSheet';
import { ShareDialog } from './ShareDialog';
import { ShareScreen } from './ShareScreen';
import { saveTeamServer } from './teamServer';
import { expiresText } from './useShare';

const LINK = 'https://calm-river.trycloudflare.com';

beforeEach(() => {
  localStorage.clear();
  delete document.documentElement.dataset.os;
});

function setup(options: { available?: boolean; reason?: string; lastEnded?: ShareStatus['lastEnded'] } = {}) {
  let share: ActiveShare | null = null;
  let lastEnded = options.lastEnded ?? null;
  const sent: unknown[] = [];
  const status = (): ShareStatus => ({
    provider: {
      name: 'cloudflared',
      available: options.available ?? true,
      ...(options.reason === undefined ? {} : { reason: options.reason }),
    },
    share,
    lastEnded,
  });
  const admin = adminRoutes({
    'GET /share': status,
    'POST /share': (request: HttpRequest) => {
      const body = JSON.parse(request.body ?? '{}') as { visibility: ActiveShare['visibility']; expiry: ActiveShare['expiry']; readOnly: boolean; team?: { server: string } };
      sent.push(body);
      share = {
        url: LINK,
        link: body.visibility === 'private' ? `${LINK}?key=k1` : LINK,
        provider: body.team ? 'team-relay' : 'cloudflared',
        relay: body.team ? new URL(body.team.server).origin : null,
        visibility: body.visibility,
        key: body.visibility === 'private' ? 'k1' : null,
        expiry: body.expiry,
        expiresAt: body.expiry === 'never' ? null : '2026-12-13T18:00:00.000Z',
        readOnly: body.readOnly,
        rateLimitPerMinute: 120,
        startedAt: '2026-12-13T17:00:00.000Z',
        requests: 0,
        ...(body.visibility === 'public' ? { warning: 'Anyone with this address can use the API.' } : {}),
      };
      return status();
    },
    'DELETE /share': () => {
      share = null;
      lastEnded = { reason: 'revoked', at: '2026-12-13T17:10:00.000Z' };
      return status();
    },
  });
  return { admin, sent };
}

it('AC-I3-1 shares a private link for an hour by default, with the URL, a QR and Copy', async () => {
  const { admin, sent } = setup();
  renderWithApi(<ShareDialog backend={RUNNING} onClose={() => undefined} />, makeApi({ admin }));
  const dialog = await screen.findByRole('dialog', { name: 'Share shop' });
  expect(await within(dialog).findByRole('radio', { name: /Anyone with the link/ })).toBeChecked();
  expect(within(dialog).getByRole('combobox', { name: 'Stop the link after' })).toHaveValue('1h');
  fireEvent.click(within(dialog).getByRole('button', { name: 'Share' }));
  expect(await within(dialog).findByText(`${LINK}?key=k1`)).toBeInTheDocument();
  expect(sent).toEqual([{ visibility: 'private', expiry: '1h', readOnly: false }]);
  expect(within(dialog).getByRole('img', { name: 'QR code for the share link of shop' })).toBeInTheDocument();
  expect(within(dialog).getByRole('button', { name: `Copy link ${LINK}?key=k1` })).toBeInTheDocument();
  expect(readUsage().has('share')).toBe(true);
});

it('AC-I3-2 sends read-only, the expiry and a team link with its server and token', async () => {
  saveTeamServer('https://team.example.com');
  const { admin, sent } = setup();
  renderWithApi(<ShareDialog backend={RUNNING} onClose={() => undefined} />, makeApi({ admin }));
  const dialog = await screen.findByRole('dialog', { name: 'Share shop' });
  fireEvent.click(await within(dialog).findByRole('radio', { name: /Team members/ }));
  const share = within(dialog).getByRole('button', { name: 'Share' });
  expect(share).toBeDisabled();
  fireEvent.change(within(dialog).getByLabelText('Team server'), { target: { value: 'https://team.example.com/' } });
  fireEvent.change(within(dialog).getByLabelText('Your team token'), { target: { value: 'tlt_abc' } });
  fireEvent.change(within(dialog).getByRole('combobox', { name: 'Stop the link after' }), { target: { value: '24h' } });
  fireEvent.click(within(dialog).getByRole('checkbox', { name: /Read only/ }));
  fireEvent.click(share);
  expect(await within(dialog).findByText(/shop is shared/)).toBeInTheDocument();
  expect(sent).toEqual([{ visibility: 'team', expiry: '24h', readOnly: true, team: { server: 'https://team.example.com/', token: 'tlt_abc' } }]);
  expect(within(dialog).getByText('Read only (GET and HEAD)', { exact: false })).toBeInTheDocument();
  expect(within(dialog).queryByText('tlt_abc')).toBeNull();
});

it('AC-I3-3 warns before and after a public link', async () => {
  const { admin } = setup();
  renderWithApi(<ShareDialog backend={RUNNING} onClose={() => undefined} />, makeApi({ admin }));
  const dialog = await screen.findByRole('dialog', { name: 'Share shop' });
  fireEvent.click(await within(dialog).findByRole('radio', { name: 'Anyone' }));
  expect(within(dialog).getByRole('note')).toHaveTextContent('A public link has no key');
  fireEvent.click(within(dialog).getByRole('button', { name: 'Share' }));
  expect(await within(dialog).findByText('Anyone with this address can use the API.')).toBeInTheDocument();
});

it('AC-I3-4 AC-M18 says how to install cloudflared when it is missing, and Share stays disabled with that reason', async () => {
  document.documentElement.dataset.os = 'macos';
  const { admin } = setup({ available: false, reason: 'cloudflared is not installed. Install it to share a link.' });
  renderWithApi(<ShareDialog backend={RUNNING} onClose={() => undefined} />, makeApi({ admin }));
  const dialog = await screen.findByRole('dialog', { name: 'Share shop' });
  const alert = await within(dialog).findByRole('alert');
  expect(alert).toHaveTextContent('cloudflared is not installed');
  expect(within(alert).getByText('brew install cloudflared')).toBeInTheDocument();
  expect(within(alert).getByRole('button', { name: 'Copy the install command' })).toBeInTheDocument();
  expect(within(alert).getByRole('link', { name: 'Other ways to install cloudflared' })).toHaveAttribute('href', expect.stringContaining('developers.cloudflare.com'));
  const share = within(dialog).getByRole('button', { name: 'Share' });
  expect(share).toBeDisabled();
  expect(share).toHaveAccessibleDescription(/cloudflared is not installed/);
});

it('AC-M18: Windows and Linux get the download link and no brew command', async () => {
  document.documentElement.dataset.os = 'windows';
  const { admin } = setup({ available: false, reason: 'cloudflared is not installed.' });
  renderWithApi(<ShareDialog backend={RUNNING} onClose={() => undefined} />, makeApi({ admin }));
  const alert = await screen.findByRole('alert');
  expect(within(alert).queryByText('brew install cloudflared')).toBeNull();
  expect(within(alert).getByRole('link', { name: 'Other ways to install cloudflared' })).toBeInTheDocument();
});

it('AC-M18: Team members shows only when a team server is connected, and a team link needs no cloudflared', async () => {
  const { admin } = setup({ available: false, reason: 'cloudflared is not installed.' });
  renderWithApi(<ShareDialog backend={RUNNING} onClose={() => undefined} />, makeApi({ admin }));
  const dialog = await screen.findByRole('dialog', { name: 'Share shop' });
  await within(dialog).findByRole('radio', { name: /Anyone with the link/ });
  expect(within(dialog).queryByRole('radio', { name: /Team members/ })).toBeNull();
  fireEvent.click(within(dialog).getByRole('button', { name: 'Share through a team server…' }));
  const use = within(dialog).getByRole('button', { name: 'Use this server' });
  expect(use).toBeDisabled();
  fireEvent.change(within(dialog).getByLabelText('Team server'), { target: { value: 'https://team.example.com' } });
  fireEvent.click(use);
  expect(within(dialog).getByRole('radio', { name: /Team members/ })).toBeChecked();
  expect(within(dialog).queryByRole('alert')).toBeNull();
});

it('AC-I3-5 stops the link at once and says why the last one ended', async () => {
  const { admin } = setup();
  renderWithApi(<ShareDialog backend={RUNNING} onClose={() => undefined} />, makeApi({ admin }));
  const dialog = await screen.findByRole('dialog', { name: 'Share shop' });
  fireEvent.click(await within(dialog).findByRole('button', { name: 'Share' }));
  fireEvent.click(await within(dialog).findByRole('button', { name: 'Stop sharing' }));
  expect(await within(dialog).findByText('The last link ended because you stopped it.')).toBeInTheDocument();
  expect(within(dialog).getByRole('button', { name: 'Share' })).toBeInTheDocument();
});

it('AC-I3-6 a stopped backend has no link to share', () => {
  const { admin } = setup();
  renderWithApi(<ShareDialog backend={STOPPED} onClose={() => undefined} />, makeApi({ admin }));
  expect(screen.getByText('Start shop to share a link to it.')).toBeInTheDocument();
  expect(admin).not.toHaveBeenCalled();
});

it('AC-I3-7 Connect has a Share a link tab, and its Your app tab shows the open link with Stop sharing', async () => {
  const { admin } = setup();
  renderWithApi(<ConnectSheet backend={RUNNING} onClose={() => undefined} />, makeApi({ admin, listBackends: () => Promise.resolve([RUNNING]) }));
  fireEvent.click(screen.getByRole('tab', { name: 'Share a link' }));
  fireEvent.click(await screen.findByRole('button', { name: 'Share' }));
  expect(await screen.findByText(`${LINK}?key=k1`)).toBeInTheDocument();
  fireEvent.click(screen.getByRole('tab', { name: 'Your app' }));
  const summary = await screen.findByRole('group', { name: 'Share link of shop' });
  fireEvent.click(within(summary).getByRole('button', { name: 'Stop sharing shop' }));
  await waitFor(() => {
    expect(screen.queryByRole('group', { name: 'Share link of shop' })).toBeNull();
  });
});

it('AC-I3-8 the Share place lists every backend and opens the dialog for a running one', async () => {
  const { admin } = setup();
  const other = { ...STOPPED, path: '/work/blog', name: 'blog' };
  renderWithApi(<ShareScreen />, makeApi({ admin, listBackends: () => Promise.resolve([RUNNING, other]) }));
  const list = await screen.findByRole('list', { name: 'Backends' });
  expect(within(within(list).getByRole('listitem', { name: 'blog' })).getByRole('button', { name: 'Share a link…' })).toBeDisabled();
  fireEvent.click(within(within(list).getByRole('listitem', { name: 'shop' })).getByRole('button', { name: 'Share a link…' }));
  const dialog = await screen.findByRole('dialog', { name: 'Share shop' });
  fireEvent.click(await within(dialog).findByRole('button', { name: 'Share' }));
  await within(dialog).findByText(/shop is shared/);
  fireEvent.click(within(dialog).getByRole('button', { name: 'Close' }));
  expect(await within(list).findByRole('group', { name: 'Share link of shop' })).toBeInTheDocument();
});

it('AC-I3-9 says when the link stops', () => {
  const now = new Date('2026-12-13T12:00:00');
  const base = { expiresAt: null } as unknown as ActiveShare;
  expect(expiresText(base, now)).toBe('when you stop it or stop the backend');
  expect(expiresText({ ...base, expiresAt: new Date('2026-12-13T13:00:00').toISOString() }, now)).toMatch(/^at /);
  expect(expiresText({ ...base, expiresAt: new Date('2026-12-14T13:00:00').toISOString() }, now)).toMatch(/ at /);
});
