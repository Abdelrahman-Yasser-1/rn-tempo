import { act, fireEvent, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { App } from '../shell/App';
import { makeApi, renderWithApi, STOPPED } from '../test/fakeApi';
import { Studio } from './Studio';

beforeEach(() => {
  localStorage.clear();
  delete document.documentElement.dataset.tone;
});
const backends = [STOPPED, { ...STOPPED, name: 'blog', path: '/work/blog' }];
async function openShop() {
  await userEvent.dblClick(
    await within(screen.getByRole('region', { name: 'Projects' })).findByRole('option', {
      name: 'shop',
    }),
  );
}
describe('Studio integration', () => {
  it('AC-1 App opens Overview as a section page without nested backend navigation', async () => {
    renderWithApi(<App />, makeApi({ listBackends: () => Promise.resolve(backends) }));
    await openShop();
    expect(screen.getByRole('tab', { name: 'shop' })).toHaveAttribute('aria-selected', 'true');
    expect(screen.queryByRole('tablist', { name: 'Backend sections' })).toBeNull();
    expect(screen.getByRole('tab', { name: 'Overview' })).toHaveAttribute('aria-selected', 'true');
    expect(screen.getByRole('banner', { name: 'Studio' })).toBeInTheDocument();
    expect(screen.getByRole('main')).toBeInTheDocument();
    expect(screen.getByRole('navigation', { name: 'Project navigation' })).toBeInTheDocument();
    await userEvent.click(screen.getByRole('option', { name: 'Requests' }));
    expect(screen.getByRole('heading', { name: 'Requests' })).toBeInTheDocument();
    expect(screen.queryByRole('tablist', { name: 'Backend sections' })).toBeNull();
  });
  it('AC-2 keyboard switches and closes project tabs and toggles panes without closing Home', async () => {
    const api = makeApi({ listBackends: () => Promise.resolve(backends) });
    const search = vi.fn();
    renderWithApi(<Studio onSearch={search} />, api);
    await openShop();
    const key = (key: string, altKey = false) => {
      fireEvent.keyDown(document, { key, metaKey: true, altKey });
    };
    key('b');
    expect(screen.queryByRole('navigation', { name: 'Project navigation' })).toBeNull();
    key('b');
    expect(screen.getByRole('navigation', { name: 'Project navigation' })).toBeInTheDocument();
    key('b', true);
    expect(screen.getByRole('complementary', { name: 'Project context' })).toBeInTheDocument();
    key('j');
    expect(screen.getByRole('region', { name: 'Bottom drawer' })).toBeInTheDocument();
    key('k');
    expect(search).toHaveBeenCalledOnce();
    expect(screen.getByRole('combobox', { name: /Search/ })).toHaveFocus();
    fireEvent.keyDown(screen.getByRole('combobox', { name: /Search/ }), { key: 'Escape' });
    key('1');
    expect(screen.getByRole('tab', { name: 'Home' })).toHaveAttribute('aria-selected', 'true');
    key('2');
    expect(screen.getByRole('tab', { name: 'shop' })).toHaveAttribute('aria-selected', 'true');
    key('w');
    expect(screen.queryByRole('tab', { name: 'shop' })).toBeNull();
    expect(screen.getByRole('tab', { name: 'Home' })).toHaveFocus();
    expect(api.stopBackend).not.toHaveBeenCalled();
    key('w');
    expect(screen.getByRole('tab', { name: 'Home' })).toBeInTheDocument();
  });
  it('AC-3 keeps project-specific sections across switches and restores a closed project', async () => {
    renderWithApi(<Studio />, makeApi({ listBackends: () => Promise.resolve(backends) }));
    await openShop();
    await userEvent.click(screen.getByRole('option', { name: 'Requests' }));
    await userEvent.selectOptions(
      screen.getByRole('combobox', { name: 'Project switcher' }),
      '/work/blog',
    );
    expect(screen.queryByRole('tablist', { name: 'Backend sections' })).toBeNull();
    expect(screen.getByRole('tab', { name: 'Overview' })).toHaveAttribute('aria-selected', 'true');
    await userEvent.click(screen.getByRole('tab', { name: 'shop' }));
    expect(screen.getByRole('heading', { name: 'Requests' })).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Close shop' }));
    await userEvent.selectOptions(
      screen.getByRole('combobox', { name: 'Project switcher' }),
      STOPPED.path,
    );
    expect(screen.getByRole('heading', { name: 'Requests' })).toBeInTheDocument();
  });
  it('AC-5 collapses both side panes below 900px and keeps explicit controls available', async () => {
    const listeners = new Set<() => void>();
    const media = {
      matches: true,
      addEventListener: (_type: string, listener: () => void) => {
        listeners.add(listener);
      },
      removeEventListener: (_type: string, listener: () => void) => {
        listeners.delete(listener);
      },
    };
    vi.stubGlobal('matchMedia', (query: string) =>
      query.includes('899px') ? media : { ...media, matches: false },
    );
    try {
      renderWithApi(<Studio />, makeApi({ listBackends: () => Promise.resolve(backends) }));
      await openShop();
      expect(screen.queryByRole('navigation', { name: 'Project navigation' })).toBeNull();
      expect(screen.queryByRole('complementary', { name: 'Project context' })).toBeNull();
      await userEvent.click(screen.getByRole('button', { name: 'Toggle sidebar' }));
      expect(screen.getByRole('navigation', { name: 'Project navigation' })).toBeInTheDocument();
      await userEvent.click(screen.getByRole('button', { name: 'Toggle right bar' }));
      expect(screen.getByRole('complementary', { name: 'Project context' })).toBeInTheDocument();
      act(() => {
        media.matches = false;
        listeners.forEach((listener) => {
          listener();
        });
      });
      expect(screen.getByRole('navigation', { name: 'Project navigation' })).toBeInTheDocument();
      expect(screen.queryByRole('complementary', { name: 'Project context' })).toBeNull();
    } finally {
      vi.unstubAllGlobals();
    }
  });
  it('AC-4 plus creates with the existing dialog and opens the result as a project tab', async () => {
    let registered: (typeof STOPPED)[] = [];
    const api = makeApi({
      listBackends: () => Promise.resolve(registered),
      pickNewFolder: () => Promise.resolve({ path: STOPPED.path, empty: true, hasBackend: false }),
      createBackend: () => {
        registered = [STOPPED];
        return Promise.resolve(STOPPED);
      },
    });
    renderWithApi(<Studio />, api);
    await userEvent.click(screen.getByRole('button', { name: 'Open project or create new' }));
    await userEvent.click(screen.getByRole('menuitem', { name: 'New project' }));
    const dialog = screen.getByRole('dialog', { name: 'New backend' });
    await userEvent.click(within(dialog).getByRole('button', { name: 'Choose folder…' }));
    await userEvent.click(within(dialog).getByRole('button', { name: 'Create backend' }));
    await waitFor(() => {
      expect(screen.getByRole('tab', { name: 'shop' })).toHaveAttribute('aria-selected', 'true');
    });
    expect(screen.queryByRole('tablist', { name: 'Backend sections' })).toBeNull();
    expect(screen.getByRole('tab', { name: 'Overview' })).toHaveAttribute('aria-selected', 'true');
  });
});

it('AC-7 Home opens focused tabs, keeps Running manager consistent and reopens persisted Recent', async () => {
  let current = STOPPED;
  const api = makeApi({
    listBackends: () => Promise.resolve([current]),
    startBackend: () =>
      Promise.resolve((current = { ...STOPPED, state: 'running', port: 8556, scheme: 'https' })),
  });
  const view = renderWithApi(<Studio />, api);
  await userEvent.click(
    await within(screen.getByRole('region', { name: 'Projects' })).findByRole('option', {
      name: 'shop',
    }),
  );
  await userEvent.click(screen.getByRole('button', { name: 'Start' }));
  await screen.findByRole('button', { name: 'Running · 1' });
  await openShop();
  await waitFor(() => expect(screen.getByRole('tab', { name: /shop/ })).toHaveFocus());
  await userEvent.click(screen.getByRole('button', { name: 'Close shop' }));
  expect(
    within(screen.getByRole('region', { name: 'Recent' })).getByRole('button', {
      name: 'Open shop',
    }),
  ).toBeInTheDocument();
  view.unmount();
  renderWithApi(<Studio />, api);
  await userEvent.click(
    await within(screen.getByRole('region', { name: 'Recent' })).findByRole('button', {
      name: 'Open shop',
    }),
  );
  expect(screen.getByRole('tab', { name: /shop/ })).toHaveAttribute('aria-selected', 'true');
});

it('AC-8 Search opens projects and sections; commands-only changes the same theme as Header', async () => {
  renderWithApi(<Studio />, makeApi({ listBackends: () => Promise.resolve(backends) }));
  await userEvent.click(screen.getByRole('button', { name: /Search/ }));
  const search = screen.getByRole('combobox', { name: /Search/ });
  await userEvent.type(search, 'blog');
  await userEvent.keyboard('{Enter}');
  expect(screen.queryByRole('dialog')).toBeNull();
  expect(screen.getByRole('tab', { name: 'blog' })).toHaveAttribute('aria-selected', 'true');
  fireEvent.keyDown(document, { key: 'p', metaKey: true, shiftKey: true });
  const input = screen.getByRole('combobox', { name: 'Command palette' });
  await userEvent.type(input, 'Dark');
  await userEvent.keyboard('{Enter}');
  expect(document.documentElement.dataset.tone).toBe('dark');
  expect(screen.getByRole('combobox', { name: 'Appearance' })).toHaveValue('dark');
  fireEvent.keyDown(document, { key: 'k', metaKey: true });
  await userEvent.type(screen.getByRole('combobox', { name: /Search/ }), 'Requests');
  await userEvent.keyboard('{Enter}');
  expect(screen.getByRole('heading', { name: 'Requests' })).toBeInTheDocument();
});

it('AC-9 native accelerators run once through menu events, use fresh state and yield to dialogs', async () => {
  let event: ((id: string) => void) | undefined;
  const setMenu = vi.fn(() => Promise.resolve());
  const api = makeApi({
    listBackends: () => Promise.resolve(backends),
    setMenu,
    onMenuCommand: (handler) => {
      event = handler;
      return Promise.resolve(vi.fn());
    },
  });
  renderWithApi(<Studio />, api);
  await waitFor(() => {
    expect(setMenu).toHaveBeenCalled();
  });
  expect(screen.queryByRole('menubar')).toBeNull();
  fireEvent.keyDown(document, { key: 'k', metaKey: true });
  expect(screen.queryByRole('dialog')).toBeNull();
  act(() => {
    event?.('search');
  });
  expect(screen.getByRole('dialog')).toBeInTheDocument();
  act(() => {
    event?.('project.new');
  });
  expect(screen.queryByRole('dialog', { name: 'New backend' })).toBeNull();
  await userEvent.keyboard('{Escape}');
  await openShop();
  act(() => {
    event?.('project.start');
  });
  await waitFor(() => {
    expect(api.startBackend).toHaveBeenCalledWith(STOPPED.path, null);
  });
  fireEvent.keyDown(document, { key: 'w', metaKey: true });
  expect(screen.getByRole('tab', { name: 'shop' })).toBeInTheDocument();
  act(() => {
    event?.('tab.close');
  });
  expect(screen.queryByRole('tab', { name: 'shop' })).toBeNull();
});

it('AC-10 web mode shows all eight menus and executes their commands through Studio', async () => {
  const api = makeApi({ listBackends: () => Promise.resolve(backends) });
  api.capabilities = { ...api.capabilities, mode: 'web', folderPicker: false };
  renderWithApi(<Studio />, api);
  expect(within(screen.getByRole('menubar')).getAllByRole('menuitem')).toHaveLength(8);
  await userEvent.click(screen.getByRole('menuitem', { name: 'View' }));
  await userEvent.click(screen.getByRole('menuitem', { name: 'Command palette' }));
  expect(screen.getByRole('combobox', { name: 'Command palette' })).toHaveFocus();
  await userEvent.type(screen.getByRole('combobox', { name: 'Command palette' }), 'Show shortcuts');
  await userEvent.keyboard('{Enter}');
  expect(
    within(screen.getByRole('region', { name: 'Studio notices' })).getByRole('status'),
  ).toHaveTextContent('keyboard shortcuts sheet');
});

it('AC-11 opens distinct section previews, promotes on double click, and returns on close', async () => {
  renderWithApi(<Studio />, makeApi({ listBackends: () => Promise.resolve(backends) }));
  await openShop();
  await userEvent.click(screen.getByRole('option', { name: 'Requests' }));
  const requests = screen.getByRole('tab', { name: 'Requests' });
  expect(requests).toHaveAttribute('data-preview', 'true');
  expect(screen.getByRole('heading', { name: 'Requests' })).toBeInTheDocument();
  await userEvent.dblClick(requests);
  expect(requests).toHaveAttribute('data-preview', 'false');
  await userEvent.dblClick(screen.getByRole('option', { name: 'Data' }));
  expect(screen.getByRole('tab', { name: 'Data' })).toHaveAttribute('data-preview', 'false');
  expect(screen.getByRole('heading', { name: 'Start the backend' })).toBeInTheDocument();
  expect(screen.queryByRole('heading', { name: 'Requests' })).toBeNull();
  await userEvent.click(screen.getByRole('button', { name: 'Close Data' }));
  expect(requests).toHaveAttribute('aria-selected', 'true');
  expect(screen.getByRole('heading', { name: 'Requests' })).toBeInTheDocument();
});
