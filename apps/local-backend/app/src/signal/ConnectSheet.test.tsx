import { screen } from '@testing-library/react';
import { expect, it, vi } from 'vitest';
import { makeApi, renderWithApi, RUNNING, STOPPED } from '../test/fakeApi';
import { ConnectSheet } from './ConnectSheet';
it('AC-1 lists the four client addresses and the phone QR without tabs', async () => {
  renderWithApi(<ConnectSheet backend={RUNNING} onClose={vi.fn()} />, makeApi());
  for (const name of ['This Mac', 'iOS simulator', 'Android emulator', 'Phone on Wi-Fi'])
    expect(await screen.findByText(name)).toBeInTheDocument();
  expect(screen.getByText('https://10.0.2.2:8556')).toBeInTheDocument();
  expect(screen.getByText('https://192.168.1.20:8556')).toBeInTheDocument();
  expect(screen.getAllByRole('button', { name: /^Copy / })).toHaveLength(4);
  expect(screen.getByRole('img', { name: /QR/ })).toBeInTheDocument();
  expect(screen.queryByRole('tablist')).toBeNull();
});
it('AC-2 does not offer stopped addresses or fabricate a network address', () => {
  renderWithApi(<ConnectSheet backend={STOPPED} onClose={vi.fn()} />, makeApi());
  expect(screen.getByText(/Start shop to connect/)).toBeInTheDocument();
  expect(screen.queryByRole('img')).toBeNull();
});

it('AC-5 contains focus when an outside control tries to take it', () => {
  const outside = document.createElement('button');
  document.body.append(outside);
  try {
    renderWithApi(<ConnectSheet backend={STOPPED} onClose={vi.fn()} />, makeApi());
    outside.focus();
    expect(screen.getByRole('dialog', { name: 'Connect to shop' })).toContainElement(document.activeElement as HTMLElement);
  } finally {
    outside.remove();
  }
});
