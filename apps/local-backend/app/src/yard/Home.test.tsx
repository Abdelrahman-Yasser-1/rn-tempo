import { fireEvent, screen, within, waitFor } from '@testing-library/react';
import { expect, it, vi } from 'vitest';
import { revealTitle } from '../commands/registry';
import { markDemo } from '../guide/demo';
import { adminRoutes, makeApi, renderWithApi, RUNNING, STOPPED } from '../test/fakeApi';
import { Home } from './Home';
const props = () => ({
  onOpen: vi.fn(),
  onConnect: vi.fn(),
  onCreate: vi.fn(),
  onOpenFolder: vi.fn(),
  onForget: vi.fn(),
  onShowMe: vi.fn(),
  onGuide: vi.fn(),
  canCreate: true,
  canManage: () => true,
});
it('AC-1 shows one card per backend with its port and runs Start (A1)', async () => {
  const callbacks = props();
  const api = makeApi({ listBackends: () => Promise.resolve([STOPPED]) });
  renderWithApi(<Home {...callbacks} />, api);
  const card = await screen.findByRole('listitem', { name: 'shop' });
  expect(within(card).getByRole('heading', { level: 2, name: 'shop' })).toBeInTheDocument();
  expect(within(card).getByText(':8556')).toHaveClass('yard-chip');
  expect(screen.getByText('1 backend · 0 running · 1 stopped')).toBeInTheDocument();
  fireEvent.click(within(card).getByRole('button', { name: 'Open shop' }));
  expect(callbacks.onOpen).toHaveBeenCalledWith(STOPPED.path);
  fireEvent.click(within(card).getByRole('button', { name: 'Start' }));
  await waitFor(() => {
    expect(api.startBackend).toHaveBeenCalledWith(STOPPED.path, null);
  });
  fireEvent.click(within(card).getByRole('button', { name: 'More actions for shop' }));
  fireEvent.click(screen.getByRole('menuitem', { name: revealTitle() }));
  expect(api.reveal).toHaveBeenCalledWith(STOPPED.path, 'folder');
  fireEvent.click(within(card).getByRole('button', { name: 'More actions for shop' }));
  fireEvent.click(screen.getByRole('menuitem', { name: 'Remove from list' }));
  expect(callbacks.onForget).toHaveBeenCalledWith(STOPPED);
});
it('AC-2 opens Traffic and Settings from the card menu and offers Stop for running backends', async () => {
  const callbacks = props();
  const api = makeApi({ listBackends: () => Promise.resolve([RUNNING]) });
  renderWithApi(<Home {...callbacks} />, api);
  const card = await screen.findByRole('listitem', { name: 'shop' });
  fireEvent.click(within(card).getByRole('button', { name: 'More actions for shop' }));
  fireEvent.click(screen.getByRole('menuitem', { name: 'Traffic' }));
  expect(callbacks.onOpen).toHaveBeenLastCalledWith(RUNNING.path, 'traffic');
  fireEvent.click(within(card).getByRole('button', { name: 'More actions for shop' }));
  fireEvent.click(screen.getByRole('menuitem', { name: 'Settings' }));
  expect(callbacks.onOpen).toHaveBeenLastCalledWith(RUNNING.path, 'settings');
  fireEvent.click(within(card).getByRole('button', { name: 'Stop' }));
  await waitFor(() => {
    expect(api.stopBackend).toHaveBeenCalledWith(RUNNING.path);
  });
});
it('AC-6 leaves Settings and Start off a card the person cannot manage', async () => {
  renderWithApi(
    <Home {...props()} canManage={() => false} />,
    makeApi({ listBackends: () => Promise.resolve([STOPPED]) }),
  );
  const card = await screen.findByRole('listitem', { name: 'shop' });
  fireEvent.click(within(card).getByRole('button', { name: 'More actions for shop' }));
  expect(screen.queryByRole('menuitem', { name: 'Settings' })).toBeNull();
  expect(within(card).getByRole('button', { name: 'Start' })).toBeDisabled();
});
it('AC-3 explains an empty backend list without unbuilt actions', async () => {
  renderWithApi(<Home {...props()} />, makeApi());
  expect(await screen.findByText('No backends yet')).toBeInTheDocument();
  expect(screen.getByRole('button', { name: 'New backend' })).toBeInTheDocument();
  expect(screen.queryByText(/Did you know|soon|coming later/i)).toBeNull();
});

it('AC-4 lists devices with their CA state', async () => {
  renderWithApi(<Home {...props()} />, makeApi({
    listDevices: () => Promise.resolve({
      hasCa: true,
      problems: [],
      devices: [
        { id: 'phone', kind: 'iosSimulator', name: 'iPhone', detail: 'iOS 26', host: 'localhost', trust: 'trusted', trustNote: null, ready: true },
        { id: 'emulator-5554', kind: 'androidEmulator', name: 'Pixel', detail: 'API 35', host: '10.0.2.2', trust: 'notInstalled', trustNote: null, ready: true },
      ],
    }),
  }));
  expect(await screen.findByText('iPhone')).toBeInTheDocument();
  expect(screen.getByText('iOS simulator · iOS 26')).toBeInTheDocument();
  expect(screen.getByText('Trusted')).toBeInTheDocument();
  expect(screen.getByText('Not installed')).toBeInTheDocument();
  expect(screen.getByText('1 of 2 devices trust HTTPS.')).toBeInTheDocument();
});

it('AC-5 names its heading, list, states and progress for assistive technology', async () => {
  renderWithApi(<Home {...props()} />, makeApi({ listBackends: () => Promise.resolve([RUNNING, { ...STOPPED, path: '/work/other', name: 'other' }]) }));
  expect(screen.getAllByRole('heading', { level: 1, name: 'Workspace' })).toHaveLength(1);
  const list = await screen.findByRole('list', { name: 'Backends' });
  expect(within(list).getByRole('listitem', { name: 'shop' })).toBeInTheDocument();
  expect(within(list).getByRole('img', { name: 'Running' })).toBeInTheDocument();
  expect(within(list).getByRole('img', { name: 'Stopped' })).toBeInTheDocument();
  expect(screen.getByRole('progressbar', { name: 'Get started progress' })).toHaveAttribute('max', '15');
});
it('AC-M23: UX-16 a card has one primary action, Connect in place of QR, and no repeated name', async () => {
  const callbacks = props();
  const named = { ...RUNNING, path: '/work/Shop', name: 'shop' };
  renderWithApi(<Home {...callbacks} />, makeApi({ listBackends: () => Promise.resolve([named]) }));
  const card = await screen.findByRole('listitem', { name: 'shop' });
  const visible = within(card).getAllByRole('button').filter((button) => !button.classList.contains('yard-card-open'));
  expect(visible.map((button) => button.textContent)).toEqual(['⋮', 'Connect', 'Stop']);
  expect(card.querySelector('.signal-folder')).toBeNull();
  fireEvent.click(within(card).getByRole('button', { name: 'Connect shop' }));
  expect(callbacks.onConnect).toHaveBeenCalledWith(named);
  fireEvent.click(within(card).getByRole('button', { name: 'Open shop' }));
  expect(callbacks.onOpen).toHaveBeenCalledWith('/work/Shop');
});
it('AC-10 shares a running backend from its menu and shows the open link on its card (T17.I3)', async () => {
  const callbacks = { ...props(), onShare: vi.fn() };
  const share = {
    url: 'https://calm-river.trycloudflare.com',
    link: 'https://calm-river.trycloudflare.com?key=k1',
    provider: 'cloudflared',
    relay: null,
    visibility: 'private',
    key: 'k1',
    expiry: 'never',
    expiresAt: null,
    readOnly: true,
    rateLimitPerMinute: 120,
    startedAt: '2026-12-13T17:00:00.000Z',
    requests: 2,
  };
  const admin = adminRoutes({ 'GET /share': () => ({ provider: { name: 'cloudflared', available: true }, share, lastEnded: null }) });
  renderWithApi(<Home {...callbacks} />, makeApi({ listBackends: () => Promise.resolve([RUNNING]), admin }));
  const card = await screen.findByRole('listitem', { name: 'shop' });
  const summary = await within(card).findByRole('group', { name: 'Share link of shop' });
  expect(summary).toHaveTextContent('Anyone with the link, read only, stops when you stop it or stop the backend');
  expect(within(summary).getByRole('button', { name: 'Stop sharing shop' })).toBeInTheDocument();
});
it('AC-8: J4 groups Get started by level, ticks items from real use and leaves unbuilt features off', async () => {
  localStorage.setItem('mockyard.usage', JSON.stringify(['send-request', 'mcp']));
  const callbacks = props();
  renderWithApi(<Home {...callbacks} />, makeApi({ listBackends: () => Promise.resolve([RUNNING]) }));
  const basics = await screen.findByRole('list', { name: 'Basics' });
  expect(screen.getByRole('list', { name: 'Testing' })).toBeInTheDocument();
  expect(screen.getByRole('list', { name: 'Observe and simulate' })).toBeInTheDocument();
  expect(screen.getByRole('list', { name: 'Power' })).toBeInTheDocument();
  expect(screen.getByText('3 of 15 done')).toBeInTheDocument();
  const send = within(basics).getByText('Send a request').closest('li');
  expect(send).toHaveTextContent('Done');
  expect(within(basics).getByText('Switch a scenario').closest('li')).toHaveTextContent('Not done yet');
  expect(within(screen.getByRole('list', { name: 'Power' })).getByText('Share a link').closest('li')).toHaveTextContent('Not done yet');
  expect(screen.queryByText('Run the collection')).toBeNull();
  fireEvent.click(screen.getByRole('button', { name: 'Show me: Send a request' }));
  expect(callbacks.onShowMe).toHaveBeenCalledWith({ page: 'requests', place: 'runner' });
  localStorage.removeItem('mockyard.usage');
});
it('AC-9: J6 shows one Did you know on Home for a feature not tried yet, once Get started\'s Basics are done', async () => {
  localStorage.setItem('mockyard.usage', JSON.stringify(['connect-app', 'trust-https', 'switch-scenario', 'send-request']));
  const callbacks = props();
  renderWithApi(<Home {...callbacks} />, makeApi({ listBackends: () => Promise.resolve([RUNNING]) }));
  const banner = await screen.findByRole('complementary', { name: 'Did you know' });
  fireEvent.click(within(banner).getByRole('button', { name: 'Show me' }));
  expect(callbacks.onShowMe).toHaveBeenCalledWith({ page: 'requests', place: 'runner' });
  expect(screen.queryByRole('heading', { name: 'Get started' })).toBeNull();
  localStorage.removeItem('mockyard.usage');
});
it('AC-11: J3 makes the Shop API demo from the empty list and opens it', async () => {
  localStorage.clear();
  const callbacks = props();
  const api = makeApi({
    pickNewFolder: () => Promise.resolve({ path: '/work/demo', empty: true, hasBackend: false }),
    createBackend: () => Promise.resolve({ ...STOPPED, path: '/work/demo' }),
    startBackend: () => Promise.resolve({ ...RUNNING, path: '/work/demo' }),
    admin: adminRoutes({ 'GET /snapshots': () => ({ snapshots: [] }), 'POST /snapshots': () => ({ id: 's', name: 'Fresh demo', createdAt: '', bytes: 1, automatic: false }) }),
  });
  renderWithApi(<Home {...callbacks} />, api);
  fireEvent.click(await screen.findByRole('button', { name: 'Try the Shop API demo' }));
  await waitFor(() => { expect(callbacks.onOpen).toHaveBeenCalledWith('/work/demo'); });
});
it('AC-11: J3 shows the demo card for a backend made as the demo', async () => {
  localStorage.clear();
  markDemo(RUNNING.path);
  const callbacks = props();
  const api = makeApi({ listBackends: () => Promise.resolve([RUNNING]), admin: adminRoutes({ 'GET /snapshots': () => ({ snapshots: [] }), 'POST /snapshots': () => ({}) }) });
  renderWithApi(<Home {...callbacks} />, api);
  fireEvent.click(await screen.findByRole('button', { name: 'Learn more: Traffic' }));
  expect(callbacks.onGuide).toHaveBeenCalledWith('traffic');
  localStorage.clear();
});
it('AC-12: J2 opens setup on a first run, and Set up brings it back after Skip', async () => {
  localStorage.clear();
  renderWithApi(<Home {...props()} />, makeApi());
  fireEvent.click(await screen.findByRole('button', { name: 'Skip setup' }));
  expect(screen.queryByText(/Step 1 of 5/)).toBeNull();
  fireEvent.click(screen.getByRole('button', { name: 'Set up' }));
  expect(await screen.findByText('Step 1 of 5: Welcome')).toBeInTheDocument();
  localStorage.clear();
});
it('AC-M23: UX-4 a port clash shows once, on the card, with a Use port button that starts on the free port', async () => {
  const message = 'That port is already in use. Choose another port in Settings, or stop whatever uses it.';
  const clashed = { ...STOPPED, state: 'error' as const, error: message, suggestedPort: 8557 };
  const api = makeApi({
    listBackends: () => Promise.resolve([clashed]),
    startBackend: vi.fn((_path: string, port: number | null) =>
      port === null ? Promise.reject(new Error(message)) : Promise.resolve({ ...RUNNING, port }),
    ),
  });
  renderWithApi(<Home {...props()} />, api);
  const card = await screen.findByRole('listitem', { name: 'shop' });
  fireEvent.click(within(card).getByRole('button', { name: 'Start' }));
  await waitFor(() => {
    expect(api.startBackend).toHaveBeenCalledWith(STOPPED.path, null);
  });
  await waitFor(() => {
    expect(screen.getAllByText(message)).toHaveLength(1);
  });
  expect(within(card).getByText(message)).toBeInTheDocument();
  fireEvent.click(within(card).getByRole('button', { name: 'Use port 8557' }));
  await waitFor(() => {
    expect(api.startBackend).toHaveBeenLastCalledWith(STOPPED.path, 8557);
  });
});
it('AC-M23: UX-4 Use port N survives the refetch after a failed start, as the desktop fleet now keeps the failure', async () => {
  const message = 'Port 8556 is already in use.';
  const clashed = { ...STOPPED, state: 'error' as const, error: message, suggestedPort: 8557 };
  let failed = false;
  const api = makeApi({
    // The list reads Stopped until a start fails, then keeps reporting the failure (fleet.rs keeps it per backend).
    listBackends: vi.fn(() => Promise.resolve([failed ? clashed : STOPPED])),
    startBackend: vi.fn(() => {
      failed = true;
      return Promise.resolve(clashed);
    }),
  });
  renderWithApi(<Home {...props()} />, api);
  const card = await screen.findByRole('listitem', { name: 'shop' });
  fireEvent.click(within(card).getByRole('button', { name: 'Start' }));
  await waitFor(() => {
    expect(api.listBackends).toHaveBeenCalledTimes(2);
  });
  await new Promise((resolve) => setTimeout(resolve, 30));
  expect(within(await screen.findByRole('listitem', { name: 'shop' })).getByRole('button', { name: 'Use port 8557' })).toBeInTheDocument();
});
it('AC-M23: UX-4 a start the engine refuses outright shows once, on the card', async () => {
  const api = makeApi({
    listBackends: () => Promise.resolve([STOPPED]),
    startBackend: vi.fn(() => Promise.reject(new Error('Only the owner can start this backend.'))),
  });
  renderWithApi(<Home {...props()} />, api);
  const card = await screen.findByRole('listitem', { name: 'shop' });
  fireEvent.click(within(card).getByRole('button', { name: 'Start' }));
  expect(await within(card).findByText('Only the owner can start this backend.')).toBeInTheDocument();
  expect(screen.getAllByText('Only the owner can start this backend.')).toHaveLength(1);
});
it('AC-M16: a fresh profile sees one nudge on Home', async () => {
  localStorage.clear();
  renderWithApi(<Home {...props()} />, makeApi({ listBackends: () => Promise.resolve([RUNNING]) }));
  await screen.findByRole('listitem', { name: 'shop' });
  await screen.findByRole('heading', { name: 'Get started' });
  expect(document.querySelectorAll('[data-nudge]')).toHaveLength(1);
});
