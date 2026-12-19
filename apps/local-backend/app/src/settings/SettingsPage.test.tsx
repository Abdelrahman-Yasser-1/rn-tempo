import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';

import { WEB_CAPABILITIES } from '../api/client';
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

function setup({ backend = RUNNING, role = 'owner', certs = { hasCert: true, hasCa: true, lan: '192.168.1.20', missingAddresses: [] } }: { backend?: BackendStatus; role?: Role; certs?: CertInfo } = {}) {
  const puts: HttpRequest[] = [];
  const trust = { path: '/work/shop', required: true, trusted: true, handlers: 2 };
  const api = makeApi({
    admin: adminRoutes({
      'GET /definition': () => definition,
      'PUT /definition': (request) => (puts.push(request), JSON.parse(request.body ?? '{}') as unknown),
      'GET /stats': () => ({}),
      'GET /trust': () => trust,
      'GET /access-key': () => ({ key: 'a'.repeat(64) }),
      'POST /access-key/rotate': () => ({ key: 'b'.repeat(64) }),
      'PUT /trust': (request) => (puts.push(request), Object.assign(trust, JSON.parse(request.body ?? '{}') as { trusted: boolean })),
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

describe('Settings (T17.D4, S1 to S3)', () => {
  it('AC-D4-1: lists the sections and shows one at a time', async () => {
    setup();
    const nav = screen.getByRole('navigation', { name: 'Settings sections' });
    expect(within(nav).getAllByRole('button').map((button) => button.textContent)).toEqual(['Server and HTTPS', 'Responses', 'Simulate', 'Sign-in and OAuth', 'Push and webhooks', 'Automated tests', 'Folder trust', 'Backup']);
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
    const { api } = setup({ certs: { hasCert: false, hasCa: false, lan: null, missingAddresses: [] } });
    const section = await server();
    const off = await within(section).findByRole('status', { name: 'HTTPS is off' });
    expect(off).toHaveTextContent('There is no certificate yet, so shop responds over plain HTTP.');
    vi.mocked(api.engineCli).mockResolvedValue({ code: 0, stdout: '', stderr: 'Certificate written to /work/shop/.data/certs.\n' });
    await userEvent.click(within(off).getByRole('button', { name: 'Create certificate' }));
    expect(api.engineCli).toHaveBeenCalledWith('/work/shop', { kind: 'certs' });
    expect(await within(section).findByText('Certificate written to /work/shop/.data/certs. Restart shop to use it.')).toBeInTheDocument();
    expect(section).not.toHaveTextContent('trust mac');
  });

  it('AC-M1: Folder trust shows the state and Stop trusting sends PUT trusted: false', async () => {
    const { puts } = setup();
    await userEvent.click(await screen.findByRole('button', { name: 'Folder trust' }));
    const section = await screen.findByRole('region', { name: 'Folder trust' });
    expect(await within(section).findByText('Trusted')).toBeInTheDocument();
    await userEvent.click(within(section).getByRole('button', { name: 'Stop trusting' }));
    await waitFor(() => {
      expect(puts.map((request) => request.path)).toContain('/trust');
    });
    expect(body(puts.find((request) => request.path === '/trust'))).toEqual({ trusted: false });
    expect(await within(section).findByText('Not trusted')).toBeInTheDocument();
  });

  it('AC-M1: no Folder trust section below owner', async () => {
    setup({ role: 'admin' });
    await server();
    expect(screen.queryByRole('button', { name: 'Folder trust' })).toBeNull();
  });

  it('AC-M2: the Listen on your network switch shows the address and saves listenOnNetwork, with a restart', async () => {
    const { puts, api } = setup();
    const section = await server();
    const network = await within(section).findByRole('switch', { name: 'Listen on your network' });
    expect(network).toHaveAttribute('aria-checked', 'true');
    expect(section).toHaveTextContent('at 192.168.1.20');
    await userEvent.click(network);
    expect(bar()).toHaveTextContent('listen on your network');
    await userEvent.click(within(bar() as HTMLElement).getByRole('button', { name: 'Save and restart' }));
    await waitFor(() => {
      expect(puts).toHaveLength(1);
    });
    expect(body(puts[0])).toMatchObject({ listenOnNetwork: false });
    expect(body(puts[0])).not.toHaveProperty('publicAccess');
    await waitFor(() => {
      expect(api.startBackend).toHaveBeenCalled();
    });
  });

  it('AC-M2: Key is offered locally, shows the key with Copy, and Rotate asks first', async () => {
    const { puts } = setup();
    const section = await server();
    expect(within(section).queryByText('Access key')).toBeNull();
    await userEvent.selectOptions(await within(section).findByLabelText('Public API access'), 'key');
    expect(await within(section).findByText('a'.repeat(64))).toBeInTheDocument();
    expect(within(section).getByText('Key mode starts when you save.')).toBeInTheDocument();
    expect(within(section).getByRole('button', { name: 'Copy access key' })).toBeInTheDocument();
    await userEvent.click(within(section).getByRole('button', { name: 'Rotate' }));
    await userEvent.click(within(await screen.findByRole('alertdialog')).getByRole('button', { name: 'Rotate' }));
    expect(await within(section).findByText('b'.repeat(64))).toBeInTheDocument();
    await userEvent.click(within(bar() as HTMLElement).getByRole('button', { name: 'Save' }));
    await waitFor(() => {
      expect(puts).toHaveLength(1);
    });
    expect(body(puts[0])).toMatchObject({ publicAccess: 'key' });
  });

  it('AC-M12: says the network address changed and remakes the certificate in one press', async () => {
    const { api } = setup({ certs: { hasCert: true, hasCa: true, lan: '192.168.7.9', missingAddresses: ['192.168.7.9'] } });
    const section = await server();
    const card = await within(section).findByRole('status', { name: 'Network address changed' });
    expect(card).toHaveTextContent('Your network address changed. Make a new certificate so phones trust it.');
    expect(card).toHaveTextContent('192.168.7.9');
    vi.mocked(api.engineCli).mockResolvedValue({ code: 0, stdout: '', stderr: 'Certificate written to /work/shop/.data/certs.\n' });
    await userEvent.click(within(card).getByRole('button', { name: 'Remake certificate' }));
    expect(api.engineCli).toHaveBeenCalledWith('/work/shop', { kind: 'certs' });
  });

  it('AC-M12: a certificate that names every address shows no warning', async () => {
    setup();
    const section = await server();
    expect(await within(section).findByRole('status', { name: 'HTTPS is on' })).toBeInTheDocument();
    expect(within(section).queryByRole('button', { name: 'Remake certificate' })).toBeNull();
  });

  it('AC-M23: UX-5 with no certificate the HTTPS switch reads off, like the card, until Create certificate turns it on', async () => {
    let hasCert = false;
    const api = makeApi({
      admin: adminRoutes({ 'GET /definition': () => definition, 'GET /stats': () => ({}) }),
      certInfo: () => Promise.resolve({ hasCert, hasCa: hasCert, lan: null, missingAddresses: [] }),
    });
    renderWithApi(<SettingsPage backend={RUNNING} onOpen={vi.fn()} />, api);
    const section = await server();
    const off = await within(section).findByRole('status', { name: 'HTTPS is off' });
    const https = within(section).getByRole('switch', { name: 'HTTPS' });
    expect(https).toHaveAttribute('aria-checked', 'false');
    expect(https).toBeDisabled();
    vi.mocked(api.engineCli).mockImplementation(() => {
      hasCert = true;
      return Promise.resolve({ code: 0, stdout: '', stderr: 'Certificate written.\n' });
    });
    await userEvent.click(within(off).getByRole('button', { name: 'Create certificate' }));
    expect(await within(section).findByRole('status', { name: 'HTTPS is on' })).toBeInTheDocument();
    expect(within(section).getByRole('switch', { name: 'HTTPS' })).toHaveAttribute('aria-checked', 'true');
  });

  it('AC-M23: UX-19 no section repeats the save-bar explanation, and long help is one line plus ?', async () => {
    localStorage.clear();
    setup();
    await server();
    const nav = screen.getByRole('navigation', { name: 'Settings sections' });
    for (const button of within(nav).getAllByRole('button')) {
      fireEvent.click(button);
      expect(screen.queryAllByText(/wait in the save bar/)).toHaveLength(0);
    }
    // Help written with inline code (a template example) stays as written; plain help is one sentence.
    for (const help of [...document.querySelectorAll('.settings-row-help')].filter((el) => el.querySelector('code') === null)) {
      expect(help.textContent.replace(/\?$/, '').trim(), help.textContent).not.toMatch(/\.\s+\S/);
    }
  });

  it('AC-M16: Settings holds Hide all tips, which turns every tip off', async () => {
    localStorage.clear();
    setup();
    await server();
    await userEvent.click(screen.getByRole('button', { name: 'Hide all tips' }));
    expect(localStorage.getItem('mockyard.tips.enabled')).toBe('false');
    expect(screen.getByRole('button', { name: 'Show tips' })).toBeInTheDocument();
    expect(document.querySelectorAll('[data-nudge]')).toHaveLength(0);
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

  it('AC-D4-69: in a browser, device trust says it runs in the desktop app and offers no device actions', async () => {
    const api = makeApi({
      capabilities: WEB_CAPABILITIES,
      admin: adminRoutes({ 'GET /definition': () => definition, 'GET /stats': () => ({}) }),
      certInfo: () => Promise.resolve({ hasCert: true, hasCa: true, lan: '192.168.1.20', missingAddresses: [] }),
    });
    renderWithApi(<SettingsPage backend={RUNNING} onOpen={vi.fn()} />, api);
    const section = await server();
    expect(await within(section).findByText(/Device discovery and installing the CA run in the desktop app/)).toBeInTheDocument();
    expect(within(section).getByRole('button', { name: 'Make a new certificate…' })).toBeInTheDocument();
    expect(within(section).queryByRole('button', { name: /Trust on this Mac/ })).toBeNull();
    // `?` help may mention a simulator; only real buttons are device actions.
    expect(within(section).queryAllByRole('button', { name: /Android|iOS|simulator/i }).filter((el) => el.tagName === 'BUTTON')).toHaveLength(0);
    expect(api.listDevices).not.toHaveBeenCalled();
    expect(screen.getByLabelText('Public API access')).toHaveDisplayValue('Open');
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

  it('AC-M23: UX-4 the stopped-server port starts at the suggested port when there is one', async () => {
    setup({ backend: { ...STOPPED, state: 'error', error: 'port 8556 is already in use', suggestedPort: 8600 } });
    const section = await server();
    expect(within(section).getByLabelText('Port')).toHaveValue('8600');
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

  it('AC-D4-9: Simulate uses the save bar like Server and HTTPS, and token lifetimes too, in one write each', async () => {
    const { puts } = setup();
    const simulateButton = screen.getByRole('button', { name: 'Simulate' });
    await waitFor(() => {
      expect(simulateButton).toHaveTextContent('on');
    });
    await userEvent.click(simulateButton);
    const simulate = screen.getByRole('region', { name: 'Simulate' });
    const network = await within(simulate).findByRole('group', { name: 'Network' });
    expect(within(network).getByRole('radio', { name: 'None' })).toBeChecked();
    await userEvent.click(within(network).getByRole('radio', { name: 'Slow 3G' }));
    const errors = within(simulate).getByLabelText('Server errors');
    expect(errors).toHaveValue('5');
    await userEvent.clear(errors);
    await userEvent.type(errors, '10');
    expect(within(simulate).queryByRole('button', { name: /^Save/ })).toBeNull();
    expect(bar()).toHaveTextContent('2 unsaved changes');
    expect(bar()).toHaveTextContent('network, server errors');
    await userEvent.click(within(bar() as HTMLElement).getByRole('button', { name: 'Save' }));
    await waitFor(() => {
      expect(puts).toHaveLength(1);
    });
    expect(puts[0]?.path).toBe('/definition');
    expect(body(puts[0])).toMatchObject({ network: { preset: '3g-slow' }, faults: { failureRate: 0.1 }, cors: definition.cors, port: 8556 });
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

  it('AC-D4-13: the Simulation switch turns every simulation off in the draft, and on again brings it back', async () => {
    setup();
    await userEvent.click(screen.getByRole('button', { name: 'Simulate' }));
    const simulate = screen.getByRole('region', { name: 'Simulate' });
    const simulation = await within(simulate).findByRole('switch', { name: 'Simulation' });
    expect(simulation).toBeChecked();
    expect(within(simulate).getByText(/5% server errors \(500\)\./)).toBeInTheDocument();
    expect(within(simulate).getByRole('button', { name: 'Turn it off here or from the bar on any screen.' })).toBeInTheDocument();
    await userEvent.click(simulation);
    expect(simulation).not.toBeChecked();
    expect(within(simulate).getByLabelText('Server errors')).toHaveValue('0');
    expect(bar()).toHaveTextContent('server errors');
    await userEvent.click(simulation);
    expect(within(simulate).getByLabelText('Server errors')).toHaveValue('5');
    expect(bar()).toBeNull();
    await userEvent.click(within(simulate).getByRole('radio', { name: 'Custom' }));
    await userEvent.type(within(simulate).getByLabelText('Download speed'), 'fast');
    expect(within(simulate).getByText(/The download speed is a number of kilobits per second/)).toBeInTheDocument();
    expect(within(bar() as HTMLElement).getByRole('button', { name: 'Save' })).toBeDisabled();
  });

  it('AC-D4-13: a request from outside the page opens Simulate', async () => {
    const api = makeApi({ admin: adminRoutes({ 'GET /definition': () => definition, 'GET /stats': () => ({}) }) });
    renderWithApi(<SettingsPage backend={RUNNING} onOpen={vi.fn()} request={{ section: 'simulate', seq: 1 }} />, api);
    expect(screen.getByRole('button', { name: 'Simulate' })).toHaveAttribute('aria-current', 'page');
    expect(await within(screen.getByRole('region', { name: 'Simulate' })).findByRole('switch', { name: 'Simulation' })).toBeChecked();
  });
});
