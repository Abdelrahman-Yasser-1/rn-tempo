import { fireEvent, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { adminRoutes, makeApi, renderWithApi, RUNNING, STOPPED } from '../test/fakeApi';
import { applyChrome } from '../shell/chrome';
import { Window } from './Window';
import { AREAS, saveSignalState, signalReducer, initialSignalState, type Area } from './signalStore';
const isArea = (value: string): value is Area => AREAS.some((area) => area === value);
beforeEach(() => {
  localStorage.clear();
});
afterEach(() => {
  delete document.documentElement.dataset.os;
});
it.each(['stopped', 'error', 'starting'] as const)(
  'AC-1 shows the %s notice and configured port',
  async (state) => {
    saveSignalState(signalReducer(initialSignalState(), { type: 'open', backend: STOPPED.path }));
    renderWithApi(
      <Window />,
      makeApi({
        listBackends: () =>
          Promise.resolve([
            { ...STOPPED, state, error: state === 'error' ? 'Port 8556 is in use' : null },
          ]),
      }),
    );
    const notice = await screen.findByRole(state === 'error' ? 'alert' : 'status', {
      name: 'Backend status',
    });
    expect(notice).toHaveTextContent(
      state === 'error'
        ? 'Port 8556 is in use'
        : state === 'starting'
          ? 'Starting shop'
          : 'shop is stopped. Start it to see and edit its mocks, content and settings.',
    );
    expect(screen.getByText('This page needs shop running.')).toBeInTheDocument();
    if (state === 'stopped') {
      expect(screen.getAllByRole('button', { name: /^Start(?: shop)?$/ })).toHaveLength(2);
      expect(within(notice).getByRole('button', { name: 'Start shop' })).toBeInTheDocument();
    }
    if (state === 'error') {
      fireEvent.click(within(notice).getByRole('button', { name: 'Change port' }));
      expect(screen.getByRole('heading', { level: 1, name: 'Settings' })).toBeInTheDocument();
      expect(within(screen.getByRole('banner')).getByText('Settings')).toBeInTheDocument();
    }
  },
);
it.each([
  ['macos', { key: 's', ctrlKey: true, metaKey: true }],
  ['windows', { key: 'b', ctrlKey: true }],
  ['linux', { key: 'b', ctrlKey: true }],
] as const)('AC-2 toggles the sidebar with the %s shortcut and opens Connect', async (os, keys) => {
  document.documentElement.dataset.os = os;
  saveSignalState(signalReducer(initialSignalState(), { type: 'open', backend: STOPPED.path }));
  renderWithApi(<Window />, makeApi({ listBackends: () => Promise.resolve([STOPPED]) }));
  fireEvent.click(await screen.findByRole('button', { name: 'Connect' }));
  expect(screen.getByRole('dialog', { name: 'Connect to shop' })).toBeInTheDocument();
  fireEvent.click(screen.getByRole('button', { name: 'Close' }));
  fireEvent.keyDown(document, keys);
  expect(document.querySelector('.signal-window')).toHaveAttribute('data-sidebar', 'false');
});

it.each(['viewer', 'admin'] as const)(
  'AC-3 preserves account and Settings permissions for %s',
  async (role) => {
    const unused = () => Promise.reject(new Error('Unexpected team operation'));
    const team: import('../api/team').TeamApi = {
      me: () =>
        Promise.resolve({
          publicOrigin: null,
          account: {
            id: 1,
            email: 'member@example.test',
            name: 'Member',
            owner: false,
            disabled: false,
            totp: false,
            recoveryCodesLeft: 0,
            invitePending: false,
            createdAt: '2026-01-01',
            lastLoginAt: null,
          },
          memberships: [{ backendId: STOPPED.path, role }],
        }),
      changePassword: unused,
      totpSetup: unused,
      totpEnable: unused,
      totpDisable: unused,
      newRecoveryCodes: unused,
      members: unused,
      invite: unused,
      setRole: unused,
      removeMember: unused,
      resetTotp: unused,
      resetLink: unused,
      accounts: unused,
      setDisabled: unused,
      apiKeys: unused,
      createApiKey: unused,
      revokeApiKey: unused,
      audit: unused,
    };
    saveSignalState(
      signalReducer(initialSignalState(), {
        type: 'open',
        backend: STOPPED.path,
        place: 'settings',
      }),
    );
    renderWithApi(<Window />, makeApi({ team, listBackends: () => Promise.resolve([STOPPED]) }));
    const account = await screen.findByRole('button', { name: 'member@example.test' });
    expect(screen.getByRole('heading', { level: 1, name: 'Settings' })).toBeInTheDocument();
    const sections = await screen.findByRole('navigation', { name: 'Settings sections' });
    if (role === 'viewer') {
      // T17.D4: a viewer opens Settings read-only, without the Team section.
      expect(screen.getByRole('status', { name: 'View only' })).toHaveTextContent('You are a viewer');
      expect(within(sections).queryByRole('button', { name: 'Team' })).toBeNull();
      expect(screen.getByRole('button', { name: 'Start' })).toBeDisabled();
    } else {
      expect(screen.queryByRole('status', { name: 'View only' })).toBeNull();
      fireEvent.click(within(sections).getByRole('button', { name: 'Team' }));
      expect(screen.getByRole('region', { name: 'Team' })).toHaveTextContent('Start shop to see and change these settings.');
    }
    fireEvent.click(account);
    expect(screen.getByRole('dialog', { name: /your account/i })).toBeInTheDocument();
  },
);

it.each([
  ['macos', { metaKey: true }],
  ['windows', { ctrlKey: true }],
  ['linux', { ctrlKey: true }],
] as const)(
  'AC-5 opens the shortcuts on %s with modifier %j and restores focus',
  async (os, modifier) => {
    document.documentElement.dataset.os = os;
    renderWithApi(<Window />, makeApi());
    const opener = screen.getByRole('button', { name: /^Search/ });
    opener.focus();
    fireEvent.keyDown(document, { key: '/', ...modifier });
    const sheet = await screen.findByRole('dialog', { name: 'Keyboard shortcuts' });
    expect(sheet).toHaveAttribute('aria-modal', 'true');
    const close = within(sheet).getByRole('button', { name: 'Close' });
    expect(close).toHaveFocus();
    fireEvent.keyDown(close, { key: 'Escape' });
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(opener).toHaveFocus();
  },
);

it('AC-5 exposes ordered landmarks and removes a closed sidebar from keyboard navigation', async () => {
  const user = userEvent.setup();
  renderWithApi(<Window />, makeApi({ listBackends: () => Promise.resolve([STOPPED]) }));
  const toolbar = screen.getByRole('banner');
  const rail = screen.getByRole('navigation', { name: 'Places' });
  const navigation = screen.getByRole('navigation', { name: 'Backends' });
  const main = screen.getByRole('main');
  expect(toolbar.compareDocumentPosition(rail) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  expect(rail.compareDocumentPosition(navigation) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  expect(navigation.compareDocumentPosition(main) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  expect(within(main).getAllByRole('heading', { level: 1 })).toHaveLength(1);
  expect(within(rail).getByRole('button', { name: 'Home' })).toHaveAttribute('aria-current', 'page');
  const row = await within(navigation).findByRole('button', { name: 'shop, Stopped' });
  const toggle = within(toolbar).getByRole('button', { name: 'Show or hide the sidebar' });
  await user.click(toggle);
  expect(screen.queryByRole('navigation', { name: 'Backends' })).not.toBeInTheDocument();
  expect(navigation).toHaveAttribute('hidden');
  expect(screen.getByRole('navigation', { name: 'Places' })).toBeInTheDocument();
  await user.tab();
  expect(row).not.toHaveFocus();
  await user.click(toggle);
  expect(navigation).not.toHaveAttribute('hidden');
});

it('AC-7 shows all six places on the rail and opens each one (T17.C14)', async () => {
  renderWithApi(<Window />, makeApi({ listBackends: () => Promise.resolve([STOPPED]) }));
  const rail = screen.getByRole('navigation', { name: 'Places' });
  expect(within(rail).getAllByRole('button').map((b) => b.textContent)).toEqual([
    'Home',
    'Requests',
    'Mocks',
    'Content',
    'Agents',
    'Share',
  ]);
  await screen.findByRole('button', { name: 'shop, Stopped' });
  fireEvent.click(within(rail).getByRole('button', { name: 'Agents' }));
  expect(within(rail).getByRole('button', { name: 'Agents' })).toHaveAttribute('aria-current', 'page');
  expect(screen.getByRole('heading', { level: 1, name: 'Agents' })).toBeInTheDocument();
  expect(await screen.findByText('Start a backend to connect an agent to it.')).toBeInTheDocument();
  fireEvent.click(within(rail).getByRole('button', { name: 'Share' }));
  expect(within(rail).getByRole('button', { name: 'Share' })).toHaveAttribute('aria-current', 'page');
  expect(screen.getByRole('heading', { level: 1, name: 'Share' })).toBeInTheDocument();
  expect(screen.getByText(/Give someone outside your network a link/)).toBeInTheDocument();
  expect(within(await screen.findByRole('list', { name: 'Backends' })).getByRole('button', { name: 'Share a link…' })).toBeDisabled();
  expect(screen.queryByText("This place isn't built yet. A later part of the plan adds it.")).toBeNull();
  fireEvent.click(within(rail).getByRole('button', { name: 'Requests' }));
  expect(within(rail).getByRole('button', { name: 'Requests' })).toHaveAttribute('aria-current', 'page');
  expect(screen.getByRole('heading', { level: 1, name: 'Requests' })).toBeInTheDocument();
  expect(screen.getByText('This page needs shop running.')).toBeInTheDocument();
  fireEvent.click(within(rail).getByRole('button', { name: 'Content' }));
  expect(screen.getByRole('heading', { level: 1, name: 'Content' })).toBeInTheDocument();
  expect(within(screen.getByRole('banner')).getByText('shop')).toBeInTheDocument();
  fireEvent.click(within(rail).getByRole('button', { name: 'Mocks' }));
  expect(screen.getByRole('heading', { level: 1, name: 'Mocks' })).toBeInTheDocument();
  fireEvent.click(within(rail).getByRole('button', { name: 'Home' }));
  expect(screen.getByRole('heading', { level: 1, name: 'Workspace' })).toBeInTheDocument();
});

it('AC-7 keeps Home when Mocks is chosen with no backends', () => {
  renderWithApi(<Window />, makeApi());
  fireEvent.click(screen.getByRole('button', { name: 'Mocks' }));
  expect(screen.getByRole('heading', { level: 1, name: 'Workspace' })).toBeInTheDocument();
});

it('AC-M15: Traffic opened from a backend card menu on Home keeps Home lit on the rail', async () => {
  renderWithApi(<Window />, makeApi({ listBackends: () => Promise.resolve([STOPPED]) }));
  const card = await screen.findByRole('listitem', { name: 'shop' });
  fireEvent.click(within(card).getByRole('button', { name: 'More actions for shop' }));
  fireEvent.click(screen.getByRole('menuitem', { name: 'Traffic' }));
  expect(screen.getByRole('heading', { level: 1, name: 'Traffic' })).toBeInTheDocument();
  expect(within(screen.getByRole('navigation', { name: 'Places' })).getByRole('button', { current: 'page' })).toHaveAccessibleName('Home');
});

it('AC-D3-11: mounts the Traffic screen in the Traffic place, with Settings one click away', async () => {
  saveSignalState(signalReducer(initialSignalState(), { type: 'open', backend: RUNNING.path, place: 'traffic' }));
  renderWithApi(<Window />, makeApi({ listBackends: () => Promise.resolve([RUNNING]) }));
  const sections = await screen.findByRole('navigation', { name: 'Traffic sections' });
  expect(screen.getByRole('heading', { level: 2, name: 'Live requests' })).toBeInTheDocument();
  fireEvent.click(within(sections).getByRole('button', { name: 'Settings' }));
  expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent('Settings');
});

it.each(['mocks', 'content', 'traffic', 'settings'] as const)(
  'AC-5 gives the hosted %s page one primary heading',
  async (place) => {
    saveSignalState(signalReducer(initialSignalState(), { type: 'open', backend: STOPPED.path, place }));
    renderWithApi(<Window />, makeApi({ listBackends: () => Promise.resolve([STOPPED]) }));
    await screen.findByRole('button', { name: 'Connect' });
    expect(screen.getAllByRole('heading', { level: 1 })).toHaveLength(1);
    expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent(
      { mocks: 'Mocks', content: 'Content', traffic: 'Traffic', settings: 'Settings' }[place],
    );
  },
);

it('AC-5 moves focus to the sidebar toggle when its shortcut hides a focused row', async () => {
  document.documentElement.dataset.os = 'macos';
  renderWithApi(<Window />, makeApi({ listBackends: () => Promise.resolve([STOPPED]) }));
  (await screen.findByRole('button', { name: 'shop, Stopped' })).focus();
  fireEvent.keyDown(document, { key: 's', ctrlKey: true, metaKey: true });
  expect(screen.getByRole('button', { name: 'Show or hide the sidebar' })).toHaveFocus();
});

it('AC-6 J1 opens the Guide panel beside the screen and Esc returns focus to the opener', async () => {
  renderWithApi(<Window />, makeApi());
  const help = screen.getByRole('button', { name: 'Help for this screen' });
  await userEvent.click(help);
  const panel = screen.getByRole('complementary', { name: 'Guide' });
  expect(screen.queryByRole('dialog')).toBeNull();
  expect(within(panel).getByRole('region', { name: 'Home' })).toBeInTheDocument();
  expect(within(panel).getByRole('searchbox', { name: 'Search help' })).toHaveFocus();
  expect(within(panel).getByRole('button', { name: 'Show tips' })).toHaveAttribute('aria-pressed', 'true');
  expect(within(panel).getByRole('button', { name: 'Reset tips and tours' })).toBeInTheDocument();
  expect(panel).toHaveTextContent(/Works offline · \d+ pages/);
  await userEvent.keyboard('{Escape}');
  expect(screen.queryByRole('complementary', { name: 'Guide' })).toBeNull();
  expect(help).toHaveFocus();
});
it('AC-6 J1 the Guide panel follows the screen until a page is picked for it', async () => {
  saveSignalState(signalReducer(initialSignalState(), { type: 'open', backend: STOPPED.path }));
  renderWithApi(<Window />, makeApi({ listBackends: () => Promise.resolve([STOPPED]) }));
  await screen.findByRole('button', { name: 'Connect' });
  await userEvent.click(screen.getByRole('button', { name: 'Help for this screen' }));
  const panel = screen.getByRole('complementary', { name: 'Guide' });
  expect(within(panel).getByRole('region', { name: 'Mocks' })).toBeInTheDocument();
  await userEvent.type(within(panel).getByRole('searchbox', { name: 'Search help' }), 'Port already');
  await userEvent.click(within(panel).getByRole('button', { name: 'Port already in use' }));
  expect(within(panel).getByRole('region', { name: 'Port already in use' })).toBeInTheDocument();
  await userEvent.click(within(screen.getByRole('navigation', { name: 'Places' })).getByRole('button', { name: /Home/ }));
  expect(within(screen.getByRole('complementary', { name: 'Guide' })).getByRole('region', { name: 'Home' })).toBeInTheDocument();
});
it('AC-6 J1 the Help menu toggles tips and resets tips and tours', async () => {
  localStorage.setItem('mockyard.tours.seen', '["responses"]');
  renderWithApi(<Window />, makeApi());
  await userEvent.click(screen.getByRole('button', { name: 'Search' }));
  await userEvent.type(screen.getByRole('combobox'), '>Hide tips');
  await userEvent.click(screen.getByRole('option', { name: 'Hide tips' }));
  expect(localStorage.getItem('mockyard.tips.enabled')).toBe('false');
  await userEvent.click(screen.getByRole('button', { name: 'Search' }));
  await userEvent.type(screen.getByRole('combobox'), '>Reset tips');
  await userEvent.click(screen.getByRole('option', { name: 'Reset tips and tours' }));
  expect(localStorage.getItem('mockyard.tours.seen')).toBeNull();
});
it('AC-8: J4 "Show me" opens the place on a backend with its guide page beside it', async () => {
  renderWithApi(<Window />, makeApi({ listBackends: () => Promise.resolve([STOPPED]) }));
  await userEvent.click(await screen.findByRole('button', { name: 'Show me: Export OpenAPI' }));
  expect(await screen.findByRole('heading', { level: 1, name: 'Mocks' })).toBeInTheDocument();
  expect(within(screen.getByRole('complementary', { name: 'Guide' })).getByRole('region', { name: 'Export the backend' })).toBeInTheDocument();
  await userEvent.click(screen.getByRole('button', { name: 'Close the guide' }));
  await userEvent.click(within(screen.getByRole('navigation', { name: 'Places' })).getByRole('button', { name: /Home/ }));
  await userEvent.click(await screen.findByRole('button', { name: 'Show me: Connect an AI agent' }));
  expect(await screen.findByRole('dialog', { name: 'Connect an agent' })).toHaveTextContent('AI agents · 1 of 3');
});
it('AC-10: J5 the Guide panel starts the tour of its page, and Esc leaves it', async () => {
  saveSignalState(signalReducer(initialSignalState(), { type: 'open', backend: STOPPED.path }));
  renderWithApi(<Window />, makeApi({ listBackends: () => Promise.resolve([STOPPED]) }));
  await screen.findByRole('button', { name: 'Connect' });
  await userEvent.click(screen.getByRole('button', { name: 'Help for this screen' }));
  await userEvent.click(screen.getByRole('button', { name: 'Show me: the Mocks tour' }));
  const card = await screen.findByRole('dialog', { name: 'Routes' });
  expect(card).toHaveTextContent('Mocks · 1 of 4');
  expect(screen.queryByRole('complementary', { name: 'Guide' })).toBeNull();
  await userEvent.keyboard('{Escape}');
  expect(screen.queryByRole('dialog', { name: 'Routes' })).toBeNull();
  expect(localStorage.getItem('mockyard.tours.seen')).toBe('["mocks"]');
});
it('AC-6 uses Connect as the screen while connecting and returns help focus to Connect', async () => {
  saveSignalState(signalReducer(initialSignalState(), { type: 'open', backend: STOPPED.path }));
  renderWithApi(<Window />, makeApi({ listBackends: () => Promise.resolve([STOPPED]) }));
  await userEvent.click(await screen.findByRole('button', { name: 'Connect' }));
  const link = screen.getByRole('button', { name: 'Learn more' });
  await userEvent.click(link);
  const sheet = screen.getByRole('dialog', { name: 'Help: Connect' });
  expect(within(sheet).getByRole('region', { name: 'Connect' })).toBeInTheDocument();
  await userEvent.keyboard('{Escape}');
  expect(screen.getByRole('dialog', { name: 'Connect to shop' })).toBeInTheDocument();
  expect(link).toHaveFocus();
});
it('AC-6 supports Command Shift / with the actual shifted key and finds guide pages in the palette', async () => {
  document.documentElement.dataset.os = 'macos';
  renderWithApi(<Window />, makeApi());
  fireEvent.keyDown(document, { key: '?', code: 'Slash', metaKey: true, shiftKey: true });
  expect(screen.getByRole('complementary', { name: 'Guide' })).toBeInTheDocument();
  fireEvent.keyDown(document, { key: '?', code: 'Slash', metaKey: true, shiftKey: true });
  expect(screen.queryByRole('complementary', { name: 'Guide' })).toBeNull();
  await userEvent.click(screen.getByRole('button', { name: 'Search' }));
  const input = screen.getByRole('combobox');
  await userEvent.type(input, '?Port already');
  expect(screen.queryByRole('option', { name: /Open folder/ })).toBeNull();
  const result = screen.getByRole('option', { name: 'Port already in use' });
  expect(result).toHaveTextContent('Recover when a backend');
  await userEvent.click(result);
  const panel = screen.getByRole('complementary', { name: 'Guide' });
  expect(within(panel).getByRole('region', { name: 'Port already in use' })).toBeInTheDocument();
  await userEvent.type(within(panel).getByRole('searchbox', { name: 'Search help' }), 'Trust HTTPS');
  await userEvent.click(within(panel).getByRole('button', { name: 'Trust HTTPS on a device' }));
  expect(within(panel).getByRole('region', { name: 'Trust HTTPS on a device' })).toBeInTheDocument();
});

describe('the three window chromes (T17.C13, Night Yard shell T17.C14)', () => {
  afterEach(() => {
    delete document.documentElement.dataset.platform;
    delete document.documentElement.dataset.os;
  });

  const screens = [
    ['home', 'Workspace'],
    ['mocks', 'Mocks'],
    ['content', 'Content'],
    ['traffic', 'Traffic'],
    ['settings', 'Settings'],
    ['runner', 'Requests'],
    ['agents', 'Agents'],
    ['share', 'Share'],
  ] as const;

  it.each(
    (['macos', 'windows', 'linux'] as const).flatMap((chrome) =>
      screens.map(([place, heading]) => [chrome, place, heading] as const),
    ),
  )(
    'renders %s %s with one heading, the rail and a title bar that drags the window',
    async (chrome, place, heading) => {
      applyChrome(document.documentElement, chrome);
      const open = signalReducer(initialSignalState(), {
        type: 'open',
        backend: STOPPED.path,
        ...(place === 'home' || isArea(place) ? {} : { place }),
      });
      saveSignalState(
        place === 'home'
          ? signalReducer(open, { type: 'home' })
          : isArea(place)
            ? signalReducer(open, { type: 'area', area: place })
            : open,
      );
      const { container } = renderWithApi(
        <Window />,
        makeApi({ listBackends: () => Promise.resolve([STOPPED]) }),
      );
      expect(await screen.findByRole('heading', { level: 1, name: heading })).toBeInTheDocument();
      expect(screen.getAllByRole('heading', { level: 1 })).toHaveLength(1);
      expect(container.querySelector('.yard-titlebar')).toHaveAttribute(
        'data-tauri-drag-region',
        'deep',
      );
      expect(screen.getByRole('navigation', { name: 'Places' })).toBeInTheDocument();
    },
  );
});

it('AC-D1-16: "Fields from" on a crud route opens its table in Content', async () => {
  saveSignalState(signalReducer(initialSignalState(), { type: 'open', backend: RUNNING.path, place: 'mocks' }));
  const collections = [
    { name: 'products', fields: [{ name: 'title', type: 'string' }], rows: 0 },
    { name: 'cart_items', fields: [{ name: 'note', type: 'string' }], rows: 0 },
  ];
  const definition = {
    name: 'shop',
    collections,
    endpoints: [{ id: 'post.items', type: 'crud', method: 'POST', path: '/items', collection: 'cart_items', action: 'create' }],
  };
  renderWithApi(
    <Window />,
    makeApi({
      listBackends: () => Promise.resolve([RUNNING]),
      admin: adminRoutes({
        'GET /definition': () => definition,
        'GET /scenarios': () => ({ active: {}, endpoints: [] }),
        'GET /stats': () => ({ requestsPerMinute: 0, total: 0, errors: 0, errorRate: 0, collections: {}, endpoints: [] }),
        'GET /collections': () => collections,
        'GET /collections/:name/rows': () => ({ rows: [], total: 0 }),
      }),
    }),
  );
  await userEvent.click(await screen.findByRole('button', { name: 'Open the cart_items table in Content' }));
  expect(screen.getByRole('heading', { level: 1, name: 'Content' })).toBeInTheDocument();
  const list = await screen.findByRole('navigation', { name: 'Content sections' });
  expect(within(list).getByRole('button', { current: 'page' })).toHaveTextContent('cart_items');
});
it('AC-D4-43: removing the backend from Settings, Backup goes Home and takes it off the list', async () => {
  saveSignalState(signalReducer(initialSignalState(), { type: 'open', backend: STOPPED.path, place: 'settings' }));
  let list = [STOPPED];
  const api = makeApi({
    listBackends: () => Promise.resolve(list),
    removeBackend: (path: string) => {
      list = list.filter((backend) => backend.path !== path);
      return Promise.resolve();
    },
  });
  renderWithApi(<Window />, api);
  const sections = await screen.findByRole('navigation', { name: 'Settings sections' });
  await userEvent.click(within(sections).getByRole('button', { name: 'Backup' }));
  await userEvent.click(within(screen.getByRole('group', { name: 'Remove this backend' })).getByRole('button', { name: 'Remove…' }));
  await userEvent.type(within(screen.getByRole('dialog', { name: 'Remove shop?' })).getByLabelText('Type shop to confirm'), 'shop{Enter}');
  expect(await screen.findByRole('heading', { level: 1, name: 'Workspace' })).toBeInTheDocument();
  expect(within(screen.getByRole('navigation', { name: 'Places' })).getByRole('button', { name: 'Home' })).toHaveAttribute('aria-current', 'page');
  expect(screen.queryByRole('navigation', { name: 'Settings sections' })).toBeNull();
});

describe('AC-M23: UX-1 the Backends column lives on Home only', () => {
  const OTHER = { ...STOPPED, path: '/work/blog', name: 'blog' };
  it('shows no Backends column inside a backend, and keeps it on Home', async () => {
    saveSignalState(signalReducer(initialSignalState(), { type: 'open', backend: STOPPED.path, place: 'content' }));
    renderWithApi(<Window />, makeApi({ listBackends: () => Promise.resolve([STOPPED, OTHER]) }));
    await screen.findByRole('button', { name: 'Switch backend: shop' });
    expect(screen.queryByRole('navigation', { name: 'Backends' })).toBeNull();
    fireEvent.click(within(screen.getByRole('navigation', { name: 'Places' })).getByRole('button', { name: 'Home' }));
    expect(await screen.findByRole('navigation', { name: 'Backends' })).toBeInTheDocument();
  });
  it('switches backend from the breadcrumb and stays in Content', async () => {
    saveSignalState(signalReducer(initialSignalState(), { type: 'open', backend: STOPPED.path, place: 'content' }));
    renderWithApi(<Window />, makeApi({ listBackends: () => Promise.resolve([STOPPED, OTHER]) }));
    fireEvent.click(await screen.findByRole('button', { name: 'Switch backend: shop' }));
    const switcher = screen.getByRole('listbox', { name: 'Backends' });
    expect(within(switcher).getByRole('option', { name: /^shop/ })).toHaveAttribute('aria-selected', 'true');
    fireEvent.click(within(switcher).getByRole('option', { name: /^blog/ }));
    expect(await screen.findByRole('button', { name: 'Switch backend: blog' })).toBeInTheDocument();
    expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent('Content');
  });
  it('moves through the switcher with the arrow keys and Enter', async () => {
    saveSignalState(signalReducer(initialSignalState(), { type: 'open', backend: STOPPED.path, place: 'settings' }));
    renderWithApi(<Window />, makeApi({ listBackends: () => Promise.resolve([STOPPED, OTHER]) }));
    await userEvent.click(await screen.findByRole('button', { name: 'Switch backend: shop' }));
    await userEvent.keyboard('{ArrowDown}{Enter}');
    expect(await screen.findByRole('button', { name: 'Switch backend: blog' })).toBeInTheDocument();
    expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent('Settings');
  });
});

it.each(['mocks', 'content', 'runner', 'traffic', 'settings'] as const)('AC-M16: a fresh profile sees at most one nudge in %s', async (place) => {
  localStorage.clear();
  saveSignalState(signalReducer(initialSignalState(), { type: 'open', backend: RUNNING.path, place }));
  renderWithApi(<Window />, makeApi({ listBackends: () => Promise.resolve([RUNNING]) }));
  await screen.findByRole('button', { name: 'Switch backend: shop' });
  await new Promise((resolve) => setTimeout(resolve, 50));
  expect(document.querySelectorAll('[data-nudge]').length).toBeLessThanOrEqual(1);
});

it('AC-M23: UX-11 the sidebar shortcut folds the Mocks routes column away and back, and the column never stacks', async () => {
  document.documentElement.dataset.os = 'macos';
  saveSignalState(signalReducer(initialSignalState(), { type: 'open', backend: RUNNING.path, place: 'mocks' }));
  const definition = { name: 'shop', collections: [], endpoints: [{ id: 'get.a', type: 'static', method: 'GET', path: '/a', response: { status: 200, body: {} } }] };
  renderWithApi(
    <Window />,
    makeApi({
      listBackends: () => Promise.resolve([RUNNING]),
      admin: adminRoutes({
        'GET /definition': () => definition,
        'GET /scenarios': () => ({ active: {}, endpoints: [] }),
        'GET /stats': () => ({ requestsPerMinute: 0, total: 0, errors: 0, errorRate: 0, collections: {}, endpoints: [] }),
      }),
    }),
  );
  expect(await screen.findByRole('heading', { name: 'Routes' })).toBeInTheDocument();
  fireEvent.keyDown(document, { key: 's', ctrlKey: true, metaKey: true });
  expect(screen.queryByRole('heading', { name: 'Routes' })).toBeNull();
  fireEvent.click(screen.getByRole('button', { name: 'Show routes' }));
  expect(screen.getByRole('heading', { name: 'Routes' })).toBeInTheDocument();
  fireEvent.click(screen.getByRole('button', { name: 'Hide routes' }));
  expect(screen.queryByRole('heading', { name: 'Routes' })).toBeNull();
});
