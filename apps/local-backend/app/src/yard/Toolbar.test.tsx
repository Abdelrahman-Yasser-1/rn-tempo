import { fireEvent, screen } from '@testing-library/react';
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
    <Toolbar {...callbacks} backend={backend} place="mocks" />,
    makeApi(),
  );
  expect(screen.getByText(subtitle)).toBeInTheDocument();
  expect(screen.getByText('shop')).toBeInTheDocument();
  expect(screen.getByText('Mocks')).toBeInTheDocument();
});
it('AC-3 names a rail area in the title bar (T17.C14)', () => {
  renderWithApi(<Toolbar {...callbacks} area="agents" />, makeApi());
  expect(screen.getByText('Agents')).toBeInTheDocument();
  expect(screen.getByRole('banner')).toHaveAttribute('data-tauri-drag-region', 'deep');
});
it('AC-2 describes Home and opens search', () => {
  renderWithApi(<Toolbar {...callbacks} />, makeApi());
  expect(screen.getByText('Workspace')).toBeInTheDocument();
  screen.getByRole('button', { name: /Search/ }).click();
  expect(callbacks.onSearch).toHaveBeenCalled();
  screen.getByRole('button', { name: /Help/ }).click();
  expect(callbacks.onHelp).toHaveBeenCalledOnce();
});
it('AC-M23: UX-17 has no Device QR: Connect holds the QR', () => {
  renderWithApi(<Toolbar {...callbacks} backend={RUNNING} place="mocks" />, makeApi());
  expect(screen.queryByRole('button', { name: 'Device QR' })).toBeNull();
  fireEvent.click(screen.getByRole('button', { name: 'Connect' }));
  expect(callbacks.onConnect).toHaveBeenCalled();
});
