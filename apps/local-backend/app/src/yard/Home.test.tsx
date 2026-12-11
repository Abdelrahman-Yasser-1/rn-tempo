import { fireEvent, screen, within, waitFor } from '@testing-library/react';
import { expect, it, vi } from 'vitest';
import { revealTitle } from '../commands/registry';
import { makeApi, renderWithApi, RUNNING, STOPPED } from '../test/fakeApi';
import { Home } from './Home';
const props = () => ({
  onOpen: vi.fn(),
  onCreate: vi.fn(),
  onOpenFolder: vi.fn(),
  onForget: vi.fn(),
  recent: [],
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
it('AC-2 opens Traffic and Settings from the card and offers Stop for running backends', async () => {
  const callbacks = props();
  const api = makeApi({ listBackends: () => Promise.resolve([RUNNING]) });
  renderWithApi(<Home {...callbacks} />, api);
  const card = await screen.findByRole('listitem', { name: 'shop' });
  fireEvent.click(within(card).getByRole('button', { name: 'Traffic' }));
  expect(callbacks.onOpen).toHaveBeenLastCalledWith(RUNNING.path, 'traffic');
  fireEvent.click(within(card).getByRole('button', { name: 'Settings' }));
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
  expect(within(card).queryByRole('button', { name: 'Settings' })).toBeNull();
  expect(within(card).getByRole('button', { name: 'Start' })).toBeDisabled();
});
it('AC-3 explains an empty backend list without unbuilt actions', async () => {
  renderWithApi(<Home {...props()} />, makeApi());
  expect(await screen.findByText('No backends yet')).toBeInTheDocument();
  expect(screen.getByRole('button', { name: 'New backend' })).toBeInTheDocument();
  expect(screen.queryByText(/Did you know|soon|coming later/i)).toBeNull();
});

it('AC-4 lists devices without claiming certificate trust detection', async () => {
  renderWithApi(<Home {...props()} />, makeApi({
    listSimulators: () => Promise.resolve([{ udid: 'phone', name: 'iPhone', runtime: 'iOS 26' }]),
  }));
  expect(await screen.findByText('iPhone')).toBeInTheDocument();
  expect(screen.getByText('iOS 26')).toBeInTheDocument();
  expect(screen.getByText('Simulators and phones that can reach this Mac.')).toBeInTheDocument();
  expect(screen.queryByText(/CA state|certificate/)).toBeNull();
});

it('AC-5 names its heading, list, states and progress for assistive technology', async () => {
  renderWithApi(<Home {...props()} />, makeApi({ listBackends: () => Promise.resolve([RUNNING, { ...STOPPED, path: '/work/other', name: 'other' }]) }));
  expect(screen.getAllByRole('heading', { level: 1, name: 'Workspace' })).toHaveLength(1);
  const list = await screen.findByRole('list', { name: 'Backends' });
  expect(within(list).getByRole('listitem', { name: 'shop' })).toBeInTheDocument();
  expect(within(list).getByRole('img', { name: 'Running' })).toBeInTheDocument();
  expect(within(list).getByRole('img', { name: 'Stopped' })).toBeInTheDocument();
  expect(screen.getByRole('progressbar', { name: 'Get started progress' })).toHaveAttribute('max', '3');
});
