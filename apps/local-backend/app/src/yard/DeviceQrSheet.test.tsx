import { screen } from '@testing-library/react';
import { expect, it, vi } from 'vitest';
import { makeApi, renderWithApi, RUNNING, STOPPED } from '../test/fakeApi';
import { DeviceQrSheet } from './DeviceQrSheet';

it('AC-1 shows the phone address and the CA download as QR codes over HTTPS (T17.F4)', async () => {
  renderWithApi(<DeviceQrSheet backend={RUNNING} onClose={vi.fn()} />, makeApi());
  expect(screen.getByRole('dialog', { name: 'Device QR for shop' })).toBeInTheDocument();
  expect(await screen.findByRole('img', { name: 'QR code for the phone API address' })).toBeInTheDocument();
  expect(screen.getByText('https://192.168.1.20:8556')).toBeInTheDocument();
  expect(screen.getByRole('img', { name: 'QR code to download the CA on a phone' })).toBeInTheDocument();
});

it('AC-2 shows no QR when the backend is stopped or the Mac has no network', async () => {
  const { unmount } = renderWithApi(<DeviceQrSheet backend={STOPPED} onClose={vi.fn()} />, makeApi());
  expect(screen.getByText('Start shop to show its QR code.')).toBeInTheDocument();
  expect(screen.queryByRole('img')).toBeNull();
  unmount();
  const api = makeApi({ certInfo: vi.fn(() => Promise.resolve({ hasCert: true, hasCa: true, lan: null })) });
  renderWithApi(<DeviceQrSheet backend={RUNNING} onClose={vi.fn()} />, api);
  expect(await screen.findByText(/not on a Wi-Fi or wired network/)).toBeInTheDocument();
  expect(screen.queryByRole('img')).toBeNull();
});
