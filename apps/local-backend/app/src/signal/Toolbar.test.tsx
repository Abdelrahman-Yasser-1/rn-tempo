import { screen } from '@testing-library/react';
import { expect, it, vi } from 'vitest';
import { makeApi, renderWithApi, RUNNING, STOPPED } from '../test/fakeApi';
import { Toolbar } from './Toolbar';
const callbacks = {
  onToggle: vi.fn(),
  onConnect: vi.fn(),
  onCreate: vi.fn(),
  onOpenFolder: vi.fn(),
  onSearch: vi.fn(),
  onHelp: vi.fn(),
  canCreate: true,
  canManage: true,
};
it.each([
  [RUNNING, 'shop, running on :8556'],
  [STOPPED, 'shop, stopped (port 8556)'],
  [{ ...STOPPED, state: 'error' as const }, 'shop, could not start'],
  [{ ...STOPPED, state: 'starting' as const }, 'shop, starting on :8556'],
])('AC-1 describes backend state accurately', (backend, subtitle) => {
  renderWithApi(
    <Toolbar {...callbacks} backend={backend} place="endpoints" backends={[backend]} />,
    makeApi(),
  );
  expect(screen.getByText(subtitle)).toBeInTheDocument();
  expect(screen.getByText('Endpoints')).toBeInTheDocument();
});
it('AC-2 describes Home and opens search', () => {
  renderWithApi(<Toolbar {...callbacks} backends={[RUNNING, STOPPED, STOPPED]} />, makeApi());
  expect(screen.getByText('1 of 3 running')).toBeInTheDocument();
  expect(screen.getByText('All backends')).toBeInTheDocument();
  screen.getByRole('button', { name: /Search/ }).click();
  expect(callbacks.onSearch).toHaveBeenCalled();
  screen.getByRole('button', { name: /Help/ }).click();
  expect(callbacks.onHelp).toHaveBeenCalledOnce();
});
