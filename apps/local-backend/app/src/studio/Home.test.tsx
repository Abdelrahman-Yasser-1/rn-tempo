import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { WEB_CAPABILITIES } from '../api/client';
import { ToastProvider } from '../components';
import { makeApi, renderWithApi, RUNNING, STOPPED } from '../test/fakeApi';
import { Home } from './Home';

const props = () => ({
  onOpen: vi.fn(),
  onCreate: vi.fn(),
  onOpenFolder: vi.fn(),
  onRemoved: vi.fn(),
  recent: [] as string[],
  canCreate: true,
  canManage: () => true,
});
function mount(api = makeApi(), callbacks = props()) {
  renderWithApi(
    <ToastProvider label="Notices" dismissLabel="Dismiss">
      <Home {...callbacks} />
    </ToastProvider>,
    api,
  );
  return callbacks;
}
describe('Studio Home', () => {
  it('AC-1 offers a first action and five honest sections', async () => {
    const callbacks = mount();
    for (const name of ['Projects', 'Devices', 'Running now', 'Get started', 'Recent'])
      expect(screen.getByRole('heading', { name })).toBeInTheDocument();
    await screen.findByText('No projects yet');
    await userEvent.click(
      within(screen.getByRole('region', { name: 'Projects' })).getAllByRole('button', {
        name: 'New project',
      })[0] as HTMLButtonElement,
    );
    expect(callbacks.onCreate).toHaveBeenCalledOnce();
    expect(screen.getByText('Add a device')).toBeInTheDocument();
    expect(screen.getByText('0 of 3 complete')).toBeInTheDocument();
  });
  it('AC-2 selects without opening, opens with Enter and double click, and has persistent actions', async () => {
    const callbacks = mount(makeApi({ listBackends: () => Promise.resolve([STOPPED]) }));
    const row = await screen.findByRole('option', { name: 'shop' });
    await userEvent.click(row);
    expect(callbacks.onOpen).not.toHaveBeenCalled();
    fireEvent.keyDown(row, { key: 'Enter' });
    expect(callbacks.onOpen).toHaveBeenCalledWith(STOPPED.path);
    fireEvent.doubleClick(row);
    expect(callbacks.onOpen).toHaveBeenCalledTimes(2);
    await userEvent.click(screen.getByRole('button', { name: 'Actions for shop' }));
    for (const name of ['Open', 'Start', 'Stop', 'Reveal', 'Remove'])
      expect(screen.getByRole('menuitem', { name })).toBeInTheDocument();
  });
  it('AC-3 start and stop update running list and checklist from engine state', async () => {
    let current = STOPPED;
    const api = makeApi({
      listBackends: () => Promise.resolve([current]),
      startBackend: () => Promise.resolve((current = RUNNING)),
      stopBackend: () => Promise.resolve((current = STOPPED)),
    });
    mount(api);
    await userEvent.click(await screen.findByRole('option', { name: 'shop' }));
    await userEvent.click(screen.getByRole('button', { name: 'Start' }));
    const running = screen.getByRole('region', { name: 'Running now' });
    expect(await within(running).findByText('https://localhost:8556')).toBeInTheDocument();
    expect(screen.getByText('2 of 3 complete')).toBeInTheDocument();
    await userEvent.click(within(running).getByRole('button', { name: 'Stop shop' }));
    await waitFor(() => expect(within(running).queryByText('https://localhost:8556')).toBeNull());
    expect(screen.getByText('1 of 3 complete')).toBeInTheDocument();
  });
  it('AC-4 confirms removal without Undo and moves focus to the next row', async () => {
    let current = [STOPPED, { ...STOPPED, name: 'blog', path: '/work/blog' }];
    const callbacks = mount(
      makeApi({
        listBackends: () => Promise.resolve(current),
        removeBackend: (path) => {
          current = current.filter((item) => item.path !== path);
          return Promise.resolve();
        },
      }),
    );
    await userEvent.click(await screen.findByRole('option', { name: 'shop' }));
    await userEvent.click(screen.getByRole('button', { name: 'Remove' }));
    expect(screen.getByRole('alertdialog')).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Cancel' }));
    expect(screen.getByRole('option', { name: 'shop' })).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Remove' }));
    await userEvent.click(
      within(screen.getByRole('alertdialog')).getByRole('button', { name: 'Remove' }),
    );
    await waitFor(() => expect(screen.queryByRole('option', { name: 'shop' })).toBeNull());
    await waitFor(() => expect(screen.getByRole('option', { name: 'blog' })).toHaveFocus());
    expect(callbacks.onRemoved).toHaveBeenCalledWith([STOPPED.path]);
    expect(screen.queryByRole('button', { name: 'Undo' })).toBeNull();
  });
  it('AC-5 hides local folder and reveal in web mode and reopens recent projects', async () => {
    const callbacks = props();
    callbacks.recent = [STOPPED.path];
    mount(
      makeApi({ capabilities: WEB_CAPABILITIES, listBackends: () => Promise.resolve([STOPPED]) }),
      callbacks,
    );
    await screen.findByRole('option', { name: 'shop' });
    expect(screen.queryByRole('button', { name: 'Open folder' })).toBeNull();
    expect(screen.queryByRole('button', { name: 'Reveal' })).toBeNull();
    expect(
      screen.getByText('Device discovery is available in the desktop app.'),
    ).toBeInTheDocument();
    await userEvent.click(
      within(screen.getByRole('region', { name: 'Recent' })).getByRole('button', {
        name: 'Open shop',
      }),
    );
    expect(callbacks.onOpen).toHaveBeenCalledWith(STOPPED.path);
  });
  it('AC-6 copies the engine URL and displays real simulator metadata without invented state', async () => {
    const user = userEvent.setup();
    mount(
      makeApi({
        listBackends: () => Promise.resolve([RUNNING]),
        listSimulators: () =>
          Promise.resolve([{ udid: 'device-1', name: 'iPhone', runtime: 'iOS 26' }]),
      }),
    );
    expect(await screen.findByText('iPhone')).toBeInTheDocument();
    expect(screen.getByText('State unavailable')).toBeInTheDocument();
    await user.click(await screen.findByRole('button', { name: 'Copy URL for shop' }));
    expect(await screen.findByText('Copied')).toBeInTheDocument();
    expect(await navigator.clipboard.readText()).toBe('https://localhost:8556');
  });
  it('AC-7 applies row menu actions to the multi-selection and preserves failures', async () => {
    const other = { ...STOPPED, name: 'blog', path: '/work/blog' };
    let current = [STOPPED, other];
    const api = makeApi({
      listBackends: () => Promise.resolve(current),
      startBackend: (path) => {
        if (path === other.path) return Promise.reject(new Error('Port occupied'));
        current = [RUNNING, other];
        return Promise.resolve(RUNNING);
      },
    });
    mount(api);
    await userEvent.click(await screen.findByRole('option', { name: 'shop' }));
    fireEvent.click(screen.getByRole('option', { name: 'blog' }), { ctrlKey: true });
    await userEvent.click(screen.getByRole('button', { name: 'Actions for shop' }));
    await userEvent.click(screen.getByRole('menuitem', { name: 'Start' }));
    expect(await screen.findByText('Port occupied')).toBeInTheDocument();
    expect(
      within(screen.getByRole('region', { name: 'Running now' })).getByText('shop'),
    ).toBeInTheDocument();
    expect(api.startBackend).toHaveBeenCalledWith(other.path, null);
  });
  it('AC-8 reports remove failures and keeps the project available', async () => {
    mount(
      makeApi({
        listBackends: () => Promise.resolve([STOPPED]),
        removeBackend: () => Promise.reject(new Error('Cannot remove')),
      }),
    );
    await userEvent.click(await screen.findByRole('option', { name: 'shop' }));
    await userEvent.click(screen.getByRole('button', { name: 'Remove' }));
    await userEvent.click(
      within(screen.getByRole('alertdialog')).getByRole('button', { name: 'Remove' }),
    );
    expect(await screen.findByText('Cannot remove')).toBeInTheDocument();
    expect(screen.getByRole('option', { name: 'shop' })).toBeInTheDocument();
  });
  it('AC-9 enforces management permissions in the toolbar and row menu', async () => {
    const callbacks = props();
    callbacks.canCreate = false;
    callbacks.canManage = () => false;
    const api = makeApi({ listBackends: () => Promise.resolve([STOPPED]) });
    mount(api, callbacks);
    await userEvent.click(await screen.findByRole('option', { name: 'shop' }));
    expect(screen.queryByRole('button', { name: 'New project' })).toBeNull();
    expect(screen.getByRole('button', { name: 'Start' })).toBeDisabled();
    await userEvent.click(screen.getByRole('button', { name: 'Actions for shop' }));
    expect(screen.getByRole('menuitem', { name: 'Remove' })).toHaveAttribute(
      'aria-disabled',
      'true',
    );
    await userEvent.click(screen.getByRole('menuitem', { name: 'Remove' }));
    expect(api.removeBackend).not.toHaveBeenCalled();
  });
});
