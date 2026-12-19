import { fireEvent, screen, within } from '@testing-library/react';
import { expect, it, vi } from 'vitest';
import type { BackendStatus } from '../api/types';
import { revealTitle } from '../commands/registry';
import { makeApi, renderWithApi, RUNNING, STOPPED } from '../test/fakeApi';
import { Sidebar } from './Sidebar';
import { initialSignalState } from './signalStore';
it('AC-M22: the Backends header says how many are running, and just "running" when all are', () => {
  renderWithApi(
    <Sidebar state={initialSignalState()} dispatch={vi.fn()} backends={[RUNNING]} onCreate={vi.fn()} onConnect={vi.fn()} onForget={vi.fn()} canCreate roleFor={() => 'owner'} />,
    makeApi(),
  );
  expect(screen.getByText('· 1 running')).toBeInTheDocument();
});

it('AC-1 groups backends by state with their ports, moves between rows and opens with Enter (A2)', () => {
  const dispatch = vi.fn();
  const blog: BackendStatus = { ...STOPPED, path: '/work/blog', name: 'blog', configuredPort: 8557 };
  renderWithApi(
    <Sidebar
      state={initialSignalState()}
      dispatch={dispatch}
      backends={[RUNNING, blog]}
      onCreate={vi.fn()}
      onConnect={vi.fn()}
      onForget={vi.fn()}
      canCreate
      roleFor={() => 'owner'}
    />,
    makeApi(),
  );
  expect(screen.getByRole('heading', { level: 2, name: 'Backends' })).toBeInTheDocument();
  expect(screen.getByText('· 1 of 2 running')).toBeInTheDocument();
  const running = screen.getByRole('region', { name: 'Running' });
  const stopped = screen.getByRole('region', { name: 'Stopped' });
  const shop = within(running).getByRole('button', { name: 'shop, Running' });
  expect(shop).toHaveTextContent(':8556');
  const row = within(stopped).getByRole('button', { name: 'blog, Stopped' });
  expect(row).toHaveTextContent(':8557');
  shop.focus();
  fireEvent.keyDown(shop, { key: 'ArrowDown' });
  expect(row).toHaveFocus();
  fireEvent.keyDown(row, { key: 'ArrowDown' });
  expect(shop).toHaveFocus();
  fireEvent.keyDown(shop, { key: 'Enter' });
  expect(dispatch).toHaveBeenCalledWith({ type: 'open', backend: RUNNING.path });
  screen.getByRole('button', { name: 'New backend' }).click();
});
it('AC-3 says when there are no backends and hides New backend without the right', () => {
  renderWithApi(
    <Sidebar
      state={initialSignalState()}
      dispatch={vi.fn()}
      backends={[]}
      onCreate={vi.fn()}
      onConnect={vi.fn()}
      onForget={vi.fn()}
      canCreate={false}
      roleFor={() => 'viewer'}
    />,
    makeApi(),
  );
  expect(screen.getByText('No backends yet.')).toBeInTheDocument();
  expect(screen.queryByRole('button', { name: 'New backend' })).toBeNull();
});
it.each(['mouse', 'keyboard'])('AC-2 opens the backend actions via %s', (method) => {
  renderWithApi(
    <Sidebar
      state={initialSignalState()}
      dispatch={vi.fn()}
      backends={[STOPPED]}
      onCreate={vi.fn()}
      onConnect={vi.fn()}
      onShare={vi.fn()}
      onForget={vi.fn()}
      canCreate
      roleFor={() => 'owner'}
    />,
    makeApi(),
  );
  const row = screen.getByRole('button', { name: /shop/ });
  if (method === 'mouse') fireEvent.contextMenu(row);
  else fireEvent.keyDown(row, { key: 'F10', shiftKey: true });
  for (const name of [
    'Open',
    'Traffic',
    'Settings',
    'Start shop',
    'Restart',
    'Connect a device…',
    'Share a link…',
    'Copy address',
    revealTitle(),
    'Remove from list',
    'Stop all backends',
  ])
    expect(screen.getByRole('menuitem', { name })).toBeInTheDocument();
  expect(screen.getByRole('menuitem', { name: 'Share a link…' })).toHaveAttribute('aria-disabled', 'true');
});
