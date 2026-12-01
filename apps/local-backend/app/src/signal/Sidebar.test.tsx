import { fireEvent, screen } from '@testing-library/react';
import { expect, it, vi } from 'vitest';
import { makeApi, renderWithApi, STOPPED } from '../test/fakeApi';
import { Sidebar } from './Sidebar';
import { initialSignalState } from './signalStore';
it('AC-1 navigates rows, expands, collapses and opens with Enter', () => {
  const dispatch = vi.fn();
  renderWithApi(
    <Sidebar
      state={initialSignalState()}
      dispatch={dispatch}
      backends={[STOPPED]}
      onCreate={vi.fn()}
      onConnect={vi.fn()}
      onForget={vi.fn()}
      canCreate
      roleFor={() => 'owner'}
    />,
    makeApi(),
  );
  const home = screen.getByRole('button', { name: 'Home' });
  home.focus();
  fireEvent.keyDown(home, { key: 'ArrowDown' });
  const backend = screen.getByRole('button', { name: /shop/ });
  expect(backend).toHaveFocus();
  fireEvent.keyDown(backend, { key: 'ArrowRight' });
  expect(dispatch).toHaveBeenCalledWith({ type: 'expand', backend: STOPPED.path, open: true });
  fireEvent.keyDown(backend, { key: 'ArrowLeft' });
  expect(dispatch).toHaveBeenCalledWith({ type: 'expand', backend: STOPPED.path, open: false });
  fireEvent.keyDown(backend, { key: 'Enter' });
  expect(dispatch).toHaveBeenCalledWith({ type: 'open', backend: STOPPED.path });
  expect(screen.getByRole('img', { name: 'Stopped' })).toBeInTheDocument();
});
it.each(['mouse', 'keyboard'])('AC-2 opens the backend actions via %s', (method) => {
  renderWithApi(
    <Sidebar
      state={initialSignalState()}
      dispatch={vi.fn()}
      backends={[STOPPED]}
      onCreate={vi.fn()}
      onConnect={vi.fn()}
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
    'Start shop',
    'Restart',
    'Connect a device…',
    'Copy address',
    'Show in Finder',
    'Remove from list',
    'Stop all backends',
  ])
    expect(screen.getByRole('menuitem', { name })).toBeInTheDocument();
  expect(screen.queryByRole('menuitem', { name: /Share/ })).toBeNull();
});
