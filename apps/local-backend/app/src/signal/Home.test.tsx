import { fireEvent, screen, within, waitFor } from '@testing-library/react';
import { expect, it, vi } from 'vitest';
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
it('AC-1 shows the real port and selection actions, and runs Start', async () => {
  const callbacks = props();
  const api = makeApi({ listBackends: () => Promise.resolve([STOPPED]) });
  renderWithApi(<Home {...callbacks} />, api);
  const row = await screen.findByRole('option', { name: 'shop' });
  fireEvent.click(row);
  expect(within(row).getByText(':8556')).toHaveClass('signal-muted');
  fireEvent.click(within(row).getByRole('button', { name: 'Open' }));
  expect(callbacks.onOpen).toHaveBeenCalledWith(STOPPED.path);
  fireEvent.click(within(row).getByRole('button', { name: 'Start' }));
  await waitFor(() => {
    expect(api.startBackend).toHaveBeenCalledWith(STOPPED.path, null);
  });
  fireEvent.click(within(row).getByRole('button', { name: 'Show in Finder' }));
  expect(api.reveal).toHaveBeenCalledWith(STOPPED.path, 'folder');
  fireEvent.click(within(row).getByRole('button', { name: 'Remove from list' }));
  expect(callbacks.onForget).toHaveBeenCalledWith(STOPPED);
});
it('AC-2 opens with Enter and offers Stop for running backends', async () => {
  const callbacks = props();
  const api = makeApi({ listBackends: () => Promise.resolve([RUNNING]) });
  renderWithApi(<Home {...callbacks} />, api);
  const row = await screen.findByRole('option', { name: 'shop' });
  fireEvent.keyDown(row, { key: 'Enter' });
  expect(callbacks.onOpen).toHaveBeenCalledWith(RUNNING.path);
  fireEvent.click(row);
  fireEvent.click(within(row).getByRole('button', { name: 'Stop' }));
  await waitFor(() => {
    expect(api.stopBackend).toHaveBeenCalledWith(RUNNING.path);
  });
});
it('AC-3 explains an empty backend list without unbuilt actions', async () => {
  renderWithApi(<Home {...props()} />, makeApi());
  expect(await screen.findByText('No backends yet')).toBeInTheDocument();
  expect(screen.getByRole('button', { name: 'New backend' })).toBeInTheDocument();
  expect(screen.queryByText(/Did you know|soon|coming later/i)).toBeNull();
});
