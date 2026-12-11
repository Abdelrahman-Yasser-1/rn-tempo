import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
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
  expect(row).toHaveAttribute('aria-selected', 'true');
  expect(within(row).getByRole('button', { name: 'Open' })).not.toHaveClass('primary');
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

it('AC-4 lists devices without claiming certificate trust detection', async () => {
  renderWithApi(<Home {...props()} />, makeApi({
    listSimulators: () => Promise.resolve([{ udid: 'phone', name: 'iPhone', runtime: 'iOS 26' }]),
  }));
  expect(await screen.findByText('iPhone')).toBeInTheDocument();
  expect(screen.getByText('iOS 26')).toBeInTheDocument();
  expect(screen.getByText('Simulators and phones that can reach this Mac.')).toBeInTheDocument();
  expect(screen.queryByText(/CA state|certificate/)).toBeNull();
});

it('AC-5 keeps Home selection washed with an accent bar and normal inline controls', () => {
  const css = readFileSync(resolve(import.meta.dirname, 'signal.css'), 'utf8');
  const selection = css.match(/\.signal-backend-rows > li\[aria-selected='true'\] \{([^}]+)\}/)?.[1];
  expect(selection).toContain('background: var(--md-elev2)');
  expect(selection).toContain('box-shadow: inset 3px 0 var(--md-live)');
  expect(selection).not.toMatch(/--md-elev\)|color:/);
});

it('AC-5 names its heading, list, states and progress for assistive technology', async () => {
  renderWithApi(<Home {...props()} />, makeApi({ listBackends: () => Promise.resolve([RUNNING, { ...STOPPED, path: '/work/other', name: 'other' }]) }));
  expect(screen.getAllByRole('heading', { level: 1 })).toHaveLength(1);
  const list = await screen.findByRole('listbox', { name: 'Backends' });
  expect(within(list).getByRole('option', { name: 'shop' })).toBeInTheDocument();
  expect(within(list).getByRole('img', { name: 'Running' })).toBeInTheDocument();
  expect(within(list).getByRole('img', { name: 'Stopped' })).toBeInTheDocument();
  expect(screen.getByRole('progressbar', { name: 'Get started progress' })).toHaveAttribute('max', '3');
});
