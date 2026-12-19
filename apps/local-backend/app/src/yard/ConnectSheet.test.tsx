import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import { expect, it, vi } from 'vitest';
import type { DeviceList } from '../api/types';
import { adminRoutes, makeApi, renderWithApi, RUNNING, STOPPED } from '../test/fakeApi';
import { ConnectSheet } from './ConnectSheet';
it('AC-1 lists the four client addresses and the phone QR on the Your app tab', async () => {
  renderWithApi(<ConnectSheet backend={RUNNING} onClose={vi.fn()} />, makeApi());
  const addresses = within(await screen.findByRole('list', { name: 'Addresses' }));
  for (const name of ['This Mac', 'iOS simulator', 'Android emulator', 'Phone on Wi-Fi'])
    expect(await addresses.findByText(name)).toBeInTheDocument();
  expect(addresses.getByText('https://10.0.2.2:8556')).toBeInTheDocument();
  expect(await addresses.findByText('https://192.168.1.20:8556')).toBeInTheDocument();
  expect(addresses.getAllByRole('button', { name: /^Copy / })).toHaveLength(4);
  expect(screen.getByRole('img', { name: 'QR code for the phone API address' })).toBeInTheDocument();
  expect(screen.getByRole('tab', { name: 'Your app' })).toHaveAttribute('aria-selected', 'true');
});
it('AC-M23: UX-17 Connect is the one QR: over HTTPS it also has the CA download for a phone', async () => {
  renderWithApi(<ConnectSheet backend={RUNNING} onClose={vi.fn()} />, makeApi());
  expect(await screen.findByRole('img', { name: 'QR code to download the CA on a phone' })).toBeInTheDocument();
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

const LIST: DeviceList = {
  hasCa: true,
  problems: ['adb was not found. Install Android platform-tools to see Android devices.'],
  devices: [
    { id: 'browsers', kind: 'browsers', name: 'Browsers on this Mac', detail: null, host: 'localhost', trust: 'trusted', trustNote: null, ready: true },
    { id: 'AAAA-1111', kind: 'iosSimulator', name: 'iPhone 16', detail: 'iOS 18.0', host: 'localhost', trust: 'notInstalled', trustNote: null, ready: true },
    { id: 'emulator-5554', kind: 'androidEmulator', name: 'Pixel 8', detail: 'API 35', host: '10.0.2.2', trust: 'unknown', trustNote: 'Android does not show its user CAs.', ready: true },
    { id: 'R58N', kind: 'androidDevice', name: 'Galaxy', detail: 'unauthorized', host: null, trust: 'unknown', trustNote: 'Allow USB debugging on the device, then refresh.', ready: false },
  ],
};

it('AC-6 the Devices tab lists each device with its URL, CA state and the step left', async () => {
  const api = makeApi({ listDevices: vi.fn(() => Promise.resolve(LIST)) });
  renderWithApi(<ConnectSheet backend={RUNNING} onClose={vi.fn()} />, api);
  fireEvent.click(screen.getByRole('tab', { name: 'Devices' }));
  const list = await screen.findByRole('list', { name: 'Devices' });
  expect(screen.getByText('1 of 4 devices trust HTTPS.')).toBeInTheDocument();
  const simulator = within(list).getByRole('listitem', { name: 'iPhone 16' });
  expect(within(simulator).getByText('https://localhost:8556')).toBeInTheDocument();
  expect(within(simulator).getByText('Not installed')).toBeInTheDocument();
  expect(within(simulator).getByText(/Restart your app/)).toBeInTheDocument();
  const emulator = within(list).getByRole('listitem', { name: 'Pixel 8' });
  expect(within(emulator).getByText('https://10.0.2.2:8556')).toBeInTheDocument();
  expect(within(emulator).getByText(/debug builds/)).toBeInTheDocument();
  const phone = within(list).getByRole('listitem', { name: 'Galaxy' });
  expect(within(phone).getByText('https://192.168.1.20:8556')).toBeInTheDocument();
  expect(within(phone).queryByRole('button', { name: /Copy CA/ })).toBeNull();
  const browsers = within(list).getByRole('listitem', { name: 'Browsers on this Mac' });
  expect(within(browsers).getByText('Trusted')).toBeInTheDocument();
  expect(within(browsers).queryByRole('button', { name: /Trust/ })).toBeNull();
  expect(screen.getByText(/adb was not found/)).toBeInTheDocument();
  expect(screen.getByRole('img', { name: 'QR code to download the CA on a phone' })).toBeInTheDocument();
  expect(api.engineCli).not.toHaveBeenCalled();
});

it('AC-7 installs the CA only when its button is pressed, then reads the states again', async () => {
  const listDevices = vi.fn(() => Promise.resolve(LIST));
  const api = makeApi({ listDevices });
  renderWithApi(<ConnectSheet backend={RUNNING} onClose={vi.fn()} />, api);
  fireEvent.click(screen.getByRole('tab', { name: 'Devices' }));
  fireEvent.click(await screen.findByRole('button', { name: 'Install CA on iPhone 16' }));
  await waitFor(() => {
    expect(api.engineCli).toHaveBeenCalledWith(RUNNING.path, { kind: 'trustIos', device: 'AAAA-1111' });
  });
  await waitFor(() => {
    expect(listDevices).toHaveBeenCalledTimes(2);
  });
  fireEvent.click(screen.getByRole('button', { name: 'Copy CA to device on Pixel 8' }));
  await waitFor(() => {
    expect(api.engineCli).toHaveBeenCalledWith(RUNNING.path, { kind: 'pushAndroid', serial: 'emulator-5554' });
  });
  fireEvent.click(within(screen.getByRole('listitem', { name: 'Pixel 8' })).getByRole('button', { name: 'Open security settings' }));
  await waitFor(() => {
    expect(api.openAndroidSecurity).toHaveBeenCalledWith('emulator-5554');
  });
});

it('AC-8 needs no certificate on an HTTP backend, and moves between tabs with the arrow keys', async () => {
  renderWithApi(<ConnectSheet backend={{ ...RUNNING, scheme: 'http' }} onClose={vi.fn()} />, makeApi({ listDevices: () => Promise.resolve(LIST) }));
  fireEvent.keyDown(screen.getByRole('tab', { name: 'Your app' }), { key: 'ArrowRight' });
  expect(screen.getByRole('tab', { name: 'Devices' })).toHaveAttribute('aria-selected', 'true');
  expect(await screen.findByText('This backend uses plain HTTP, so devices need no certificate.')).toBeInTheDocument();
  expect(screen.queryByText('Not installed')).toBeNull();
  expect(screen.queryByRole('button', { name: /Install CA/ })).toBeNull();
});

const DEFINITION = { name: 'shop', port: 8556, https: true, endpoints: [{ method: 'GET', path: '/tasks' }], collections: [] };

it('AC-8 builds the snippet for the picked framework and where the app runs (T17.F3)', async () => {
  const api = makeApi({ admin: adminRoutes({ 'GET /definition': () => DEFINITION, 'GET /settings/faults': () => ({ faults: {} }) }) });
  renderWithApi(<ConnectSheet backend={RUNNING} onClose={vi.fn()} />, api);
  const snippet = within(await screen.findByRole('region', { name: 'Snippet' }));
  expect(await snippet.findByText(/EXPO_PUBLIC_API_URL=https:\/\/localhost:8556/)).toBeInTheDocument();
  expect(await snippet.findByText(/\$\{API_URL\}\/tasks/)).toBeInTheDocument();
  fireEvent.change(snippet.getByRole('combobox', { name: 'Framework' }), { target: { value: 'kotlin' } });
  expect(snippet.getByRole('combobox', { name: 'Runs on' })).toHaveValue('android-emulator');
  expect(snippet.getAllByText(/https:\/\/10\.0\.2\.2:8556/).length).toBeGreaterThan(0);
  fireEvent.change(snippet.getByRole('combobox', { name: 'Runs on' }), { target: { value: 'phone' } });
  expect((await snippet.findAllByText(/https:\/\/192\.168\.1\.20:8556/)).length).toBeGreaterThan(0);
});

it('AC-9 a web snippet shows the CORS rule and adds the dev origin, keeping the faults', async () => {
  const puts: unknown[] = [];
  const faults = { latencyMs: 200 };
  const api = makeApi({
    admin: adminRoutes({
      'GET /definition': () => DEFINITION,
      'GET /settings/faults': () => ({ faults, cors: { origins: ['https://app.test'] } }),
      'PUT /settings/faults': (request) => {
        puts.push(JSON.parse(request.body ?? '{}'));
        return { ok: true };
      },
    }),
  });
  renderWithApi(<ConnectSheet backend={RUNNING} onClose={vi.fn()} />, api);
  const snippet = within(await screen.findByRole('region', { name: 'Snippet' }));
  fireEvent.change(snippet.getByRole('combobox', { name: 'Framework' }), { target: { value: 'web-vite' } });
  expect(await snippet.findByText(/VITE_API_URL=https:\/\/localhost:8556/)).toBeInTheDocument();
  expect(await snippet.findByText(/not http:\/\/localhost:5173/)).toBeInTheDocument();
  fireEvent.click(snippet.getByRole('button', { name: 'Allow http://localhost:5173' }));
  await waitFor(() => {
    expect(puts).toEqual([{ faults, cors: { origins: ['https://app.test', 'http://localhost:5173'] } }]);
  });
});
it('AC-M23: UX-18 Your app reads addresses, then the snippet, then the QR, with no second Your app heading', async () => {
  renderWithApi(<ConnectSheet backend={RUNNING} onClose={vi.fn()} />, makeApi());
  const addresses = await screen.findByRole('list', { name: 'Addresses' });
  const qr = await screen.findByRole('img', { name: 'QR code for the phone API address' });
  const snippet = await screen.findByRole('region', { name: 'Snippet' });
  expect(addresses.compareDocumentPosition(snippet) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  expect(snippet.compareDocumentPosition(qr) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  expect(screen.queryByRole('heading', { name: 'Your app' })).toBeNull();
});

const OFF = (listenOnNetwork: boolean) =>
  makeApi({
    admin: adminRoutes({
      'GET /definition': () => ({ name: 'shop', port: 8556, https: true, listenOnNetwork, endpoints: [], collections: [] }),
      'GET /settings/faults': () => ({ faults: {} }),
    }),
  });
const NOTICE = /This backend listens on this Mac only\. Turn on Listen on your network in Settings › Server to use it from a phone\./;

it('AC-M2: with Listen on your network off, Connect hides the phone address and QR codes and says why', async () => {
  const onSettings = vi.fn();
  renderWithApi(<ConnectSheet backend={RUNNING} onClose={vi.fn()} onSettings={onSettings} />, OFF(false));
  expect(await screen.findByText(NOTICE)).toBeInTheDocument();
  const addresses = within(screen.getByRole('list', { name: 'Addresses' }));
  expect(addresses.queryByText('Phone on Wi-Fi')).toBeNull();
  expect(addresses.getByText('This Mac')).toBeInTheDocument();
  expect(addresses.getByText('Android emulator')).toBeInTheDocument();
  expect(screen.queryByRole('img', { name: /QR code/ })).toBeNull();
  const runsOn = within(screen.getByRole('combobox', { name: 'Runs on' }));
  expect(runsOn.queryByRole('option', { name: 'Phone on Wi-Fi' })).toBeNull();
  expect(runsOn.getByRole('option', { name: 'iOS Simulator' })).toBeInTheDocument();
  fireEvent.click(screen.getByRole('button', { name: 'Open Settings' }));
  expect(onSettings).toHaveBeenCalledOnce();
});

it('AC-M2: the Devices tab shows the same line instead of the phone CA code', async () => {
  const api = { ...OFF(false), listDevices: vi.fn(() => Promise.resolve(LIST)) };
  renderWithApi(<ConnectSheet backend={RUNNING} onClose={vi.fn()} />, api);
  fireEvent.click(screen.getByRole('tab', { name: 'Devices' }));
  expect(await screen.findByText(NOTICE)).toBeInTheDocument();
  expect(screen.queryByRole('img', { name: /phone/ })).toBeNull();
});

it('AC-M2: with Listen on your network on, the phone address and QR codes stay', async () => {
  renderWithApi(<ConnectSheet backend={RUNNING} onClose={vi.fn()} />, OFF(true));
  expect(await screen.findByRole('img', { name: 'QR code for the phone API address' })).toBeInTheDocument();
  expect(screen.queryByText(NOTICE)).toBeNull();
});
