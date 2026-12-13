import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';

import type { Role } from '../api/team';
import type { BackendStatus, CertInfo, HttpRequest } from '../api/types';
import { RoleProvider } from '../hooks/team';
import { adminRoutes, makeApi, renderWithApi, RUNNING, STOPPED } from '../test/fakeApi';

import { SettingsPage } from './SettingsPage';

const definition = {
  name: 'shop',
  port: 8556,
  https: true,
  auth: { accessTtlMin: 30, refreshTtlDays: 30, seedUsers: [{ username: 'emilys', password: 'x' }] },
  media: { maxBytes: 104_857_600 },
  cors: { origins: ['http://localhost:5173'], credentials: false, maxAge: 600 },
  faults: { failureRate: 0.05, failureStatus: 500 },
  endpoints: [],
  collections: [],
};

function setup({ backend = RUNNING, role = 'owner', certs = { hasCert: true, hasCa: true, lan: '192.168.1.20' } }: { backend?: BackendStatus; role?: Role; certs?: CertInfo } = {}) {
  const puts: HttpRequest[] = [];
  const api = makeApi({
    admin: adminRoutes({
      'GET /definition': () => definition,
      'PUT /definition': (request) => (puts.push(request), JSON.parse(request.body ?? '{}') as unknown),
      'PUT /settings/faults': (request) => (puts.push(request), {}),
      'GET /stats': () => ({}),
      'GET /oauth': () => ({ enabled: false, provider: 'google', clients: [], endpoints: { issuer: '', authorizationEndpoint: '', tokenEndpoint: '', userinfoEndpoint: '', jwksUri: '', discovery: '' } }),
    }),
    certInfo: () => Promise.resolve(certs),
  });
  renderWithApi(
    <RoleProvider role={role}>
      <SettingsPage backend={backend} onOpen={vi.fn()} />
    </RoleProvider>,
    api,
  );
  return { api, puts };
}
const server = () => screen.findByRole('region', { name: 'Server and HTTPS' });
const bar = () => screen.queryByRole('region', { name: 'Unsaved changes' });
const body = (request: HttpRequest | undefined) => JSON.parse(request?.body ?? '{}') as Record<string, unknown>;

describe('Settings (T17.D4, S1 and S2)', () => {
  it('AC-D4-1: lists the sections and shows one at a time', async () => {
    setup();
    const nav = screen.getByRole('navigation', { name: 'Settings sections' });
    expect(within(nav).getAllByRole('button').map((button) => button.textContent)).toEqual(['Server and HTTPS', 'Responses', 'Simulate', 'Sign-in and OAuth', 'Push and webhooks', 'Automated tests', 'Backup']);
    expect(within(nav).getByRole('button', { name: 'Server and HTTPS' })).toHaveAttribute('aria-current', 'page');
    expect(await server()).toBeVisible();
    await userEvent.click(within(nav).getByRole('button', { name: 'Automated tests' }));
    expect(screen.getByRole('heading', { level: 2, name: 'Automated tests' })).toBeInTheDocument();
    expect(screen.getByRole('region', { name: 'Automated tests' })).toHaveTextContent('x-tempo-test-mode: 1');
    expect(screen.queryByRole('region', { name: 'Server and HTTPS' })).toBeNull();
  });

  it('AC-D4-2: shows the save bar only after a change, names it, and saves port and CORS in one write, then restarts', async () => {
    const { api, puts } = setup();
    const section = await server();
    const port = await within(section).findByLabelText('Port');
    expect(port).toHaveValue('8556');
    expect(bar()).toBeNull();
    await userEvent.clear(port);
    await userEvent.type(port, '8560');
    await userEvent.click(within(section).getByRole('button', { name: 'Add origin' }));
    await userEvent.type(within(section).getByLabelText('Origin 2'), 'https://staging.acme.dev');
    expect(bar()).toHaveTextContent('2 unsaved changes');
    expect(bar()).toHaveTextContent('port, CORS origins');
    await userEvent.click(within(bar() as HTMLElement).getByRole('button', { name: 'Save and restart' }));
    await waitFor(() => {
      expect(api.startBackend).toHaveBeenCalledWith('/work/shop', null);
    });
    expect(api.stopBackend).toHaveBeenCalledWith('/work/shop');
    expect(puts).toHaveLength(1);
    expect(body(puts[0])).toMatchObject({ port: 8560, https: true, cors: { origins: ['http://localhost:5173', 'https://staging.acme.dev'] }, auth: { seedUsers: [{ username: 'emilys' }] }, faults: { failureRate: 0.05 } });
    expect(await screen.findByText(/shop restarted with the new settings/)).toBeInTheDocument();
    expect(bar()).toBeNull();
  });

  it('AC-D4-3: Discard and Escape ask first, then put the saved values back; Command or Control and S saves', async () => {
    const { puts } = setup();
    const section = await server();
    const port = await within(section).findByLabelText('Port');
    await userEvent.clear(port);
    await userEvent.type(port, '9000');
    await userEvent.click(within(bar() as HTMLElement).getByRole('button', { name: 'Discard' }));
    const dialog = screen.getByRole('alertdialog', { name: 'Discard 1 unsaved change?' });
    await userEvent.click(within(dialog).getByRole('button', { name: 'Keep editing' }));
    expect(port).toHaveValue('9000');
    fireEvent.keyDown(port, { key: 'Escape' });
    await userEvent.click(within(screen.getByRole('alertdialog')).getByRole('button', { name: 'Discard' }));
    expect(port).toHaveValue('8556');
    expect(bar()).toBeNull();
    await userEvent.click(within(section).getByRole('switch', { name: 'CORS' }));
    expect(bar()).toHaveTextContent('CORS');
    expect(bar()).toHaveTextContent('Save');
    fireEvent.keyDown(within(section).getByRole('switch', { name: 'CORS' }), { key: 's', ctrlKey: true });
    await waitFor(() => {
      expect(puts).toHaveLength(1);
    });
    expect('cors' in body(puts[0])).toBe(false);
  });

  it('AC-D4-6: a value the engine would refuse cannot be saved and says why', async () => {
    setup();
    const section = await server();
    const port = await within(section).findByLabelText('Port');
    await userEvent.clear(port);
    await userEvent.type(port, 'abc');
    expect(port).toHaveAttribute('aria-invalid', 'true');
    expect(within(section).getByText('A port is a whole number from 1 to 65535.')).toBeInTheDocument();
    expect(within(bar() as HTMLElement).getByRole('button', { name: 'Save and restart' })).toBeDisabled();
  });

  it('AC-D4-4: says HTTPS is off when there is no certificate, and creates one in place of the CLI hint', async () => {
    const { api } = setup({ certs: { hasCert: false, hasCa: false, lan: null } });
    const section = await server();
    const off = await within(section).findByRole('status', { name: 'HTTPS is off' });
    expect(off).toHaveTextContent('There is no certificate yet, so shop responds over plain HTTP.');
    vi.mocked(api.engineCli).mockResolvedValue({ code: 0, stdout: '', stderr: 'Certificate written to /work/shop/.data/certs.\n' });
    await userEvent.click(within(off).getByRole('button', { name: 'Create certificate' }));
    expect(api.engineCli).toHaveBeenCalledWith('/work/shop', { kind: 'certs' });
    expect(await within(section).findByText('Certificate written to /work/shop/.data/certs. Restart shop to use it.')).toBeInTheDocument();
    expect(section).not.toHaveTextContent('trust mac');
  });

  it('AC-D4-4: shows HTTPS on with the trust state, and making a new certificate asks first', async () => {
    const { api } = setup();
    const section = await server();
    const on = await within(section).findByRole('status', { name: 'HTTPS is on' });
    expect(within(section).getByRole('group', { name: 'Trusted on' })).toBeInTheDocument();
    await userEvent.click(within(on).getByRole('button', { name: 'Make a new certificate…' }));
    const dialog = screen.getByRole('alertdialog', { name: 'Make a new certificate?' });
    expect(dialog).toHaveTextContent('devices that trust it keep trusting it');
    await userEvent.click(within(dialog).getByRole('button', { name: 'Cancel' }));
    expect(api.engineCli).not.toHaveBeenCalled();
    await userEvent.click(within(on).getByRole('button', { name: 'Make a new certificate…' }));
    await userEvent.click(within(screen.getByRole('alertdialog')).getByRole('button', { name: 'Make a new certificate' }));
    expect(api.engineCli).toHaveBeenCalledWith('/work/shop', { kind: 'certs' });
  });

  it('AC-D4-5: checks whether a browser call from a pasted origin would pass, with the settings on screen', async () => {
    setup();
    const section = await server();
    const check = await within(section).findByRole('form', { name: 'Check an origin' });
    await userEvent.type(within(check).getByRole('textbox'), 'http://localhost:3000');
    await userEvent.click(within(check).getByRole('button', { name: 'Check' }));
    expect(within(section).getByText(/Blocked\. http:\/\/localhost:3000 is not in the list/)).toBeInTheDocument();
    await userEvent.click(within(section).getByRole('checkbox', { name: 'Every origin' }));
    await userEvent.click(within(check).getByRole('button', { name: 'Check' }));
    expect(within(section).getByText(/Allowed\. Every origin may call this backend/)).toBeInTheDocument();
  });

  it('AC-D4-7: a role below admin sees every value read-only, with no save bar', async () => {
    setup({ role: 'editor' });
    expect(screen.getByRole('status', { name: 'View only' })).toHaveTextContent('You are an editor on this team server. Ask an admin to change settings.');
    const section = await server();
    expect(await within(section).findByLabelText('Port')).toBeDisabled();
    expect(within(section).getByRole('switch', { name: 'HTTPS' })).toBeDisabled();
    expect(bar()).toBeNull();
    await userEvent.click(screen.getByRole('button', { name: 'Push and webhooks' }));
    expect(screen.getByRole('region', { name: 'Push and webhooks' })).toHaveTextContent('Push keys are shown to admins only.');
  });

  it('AC-D4-8: while the backend cannot start on a taken port, it says so and starts on another', async () => {
    const { api } = setup({ backend: { ...STOPPED, state: 'error', error: 'port 8556 is already in use' } });
    const section = await server();
    expect(within(section).getByText(/Another program is using port 8556, so shop could not start/)).toBeInTheDocument();
    const port = within(section).getByLabelText('Port');
    expect(port).toHaveValue('8557');
    await userEvent.click(within(section).getByRole('button', { name: 'Start on this port' }));
    expect(api.startBackend).toHaveBeenCalledWith('/work/shop', 8557);
    await userEvent.click(screen.getByRole('button', { name: 'Responses' }));
    expect(screen.getByRole('region', { name: 'Responses' })).toHaveTextContent('Start shop to see and change these settings.');
  });

  it('AC-D4-9: Simulate keeps its own save and leaves CORS to Server and HTTPS; token lifetimes use the save bar', async () => {
    const { puts } = setup();
    await userEvent.click(screen.getByRole('button', { name: 'Simulate' }));
    const simulate = screen.getByRole('region', { name: 'Simulate' });
    await userEvent.click(await within(simulate).findByRole('button', { name: 'Save faults' }));
    await waitFor(() => {
      expect(puts).toHaveLength(1);
    });
    expect(puts[0]?.path).toBe('/settings/faults');
    expect(body(puts[0])).toMatchObject({ cors: definition.cors });
    expect(within(simulate).queryByText('Send CORS headers')).toBeNull();
    await userEvent.click(screen.getByRole('button', { name: 'Sign-in and OAuth' }));
    const signIn = screen.getByRole('region', { name: 'Sign-in and OAuth' });
    const access = within(signIn).getByLabelText('Access token lifetime');
    await userEvent.clear(access);
    await userEvent.type(access, '45');
    expect(bar()).toHaveTextContent('access token lifetime');
    await userEvent.click(within(bar() as HTMLElement).getByRole('button', { name: 'Save' }));
    await waitFor(() => {
      expect(puts).toHaveLength(2);
    });
    expect(body(puts[1])).toMatchObject({ auth: { accessTtlMin: 45, refreshTtlDays: 30 } });
  });
});
