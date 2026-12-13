import { expect, it } from 'vitest';
import type { Device } from '../api/types';
import { deviceUrl, installStep, networkDeviceRow, seenAgo, trustSummary } from './devices';

const device = (over: Partial<Device> = {}): Device => ({
  id: 'emulator-5554',
  kind: 'androidEmulator',
  name: 'Pixel 8',
  detail: 'API 35',
  host: '10.0.2.2',
  trust: 'unknown',
  trustNote: null,
  ready: true,
  ...over,
});

it('AC-1: gives each device the base URL for its host, and none when stopped or off the network', () => {
  const running = { scheme: 'https' as const, port: 8556 };
  expect(deviceUrl(device(), running, '192.168.1.20')).toBe('https://10.0.2.2:8556');
  expect(deviceUrl(device({ host: null }), running, '192.168.1.20')).toBe('https://192.168.1.20:8556');
  expect(deviceUrl(device({ host: null }), running, null)).toBeNull();
  expect(deviceUrl(device(), { scheme: null, port: null }, null)).toBeNull();
});

it('AC-2: sums up how many devices trust HTTPS', () => {
  expect(trustSummary([])).toBe('No devices found.');
  expect(trustSummary([device({ trust: 'trusted' })])).toBe('The device trusts HTTPS.');
  expect(trustSummary([device({ trust: 'trusted' }), device({ trust: 'trusted' })])).toBe('All 2 devices trust HTTPS.');
  expect(trustSummary([device({ trust: 'trusted' }), device(), device({ trust: 'notInstalled' })])).toBe('1 of 3 devices trust HTTPS.');
});

it('AC-3: each install names the manual step left, and an unready device has none', () => {
  expect(installStep(device({ kind: 'iosSimulator', id: 'AAAA' }))?.action).toEqual({ kind: 'trustIos', device: 'AAAA' });
  const android = installStep(device());
  expect(android?.action).toEqual({ kind: 'pushAndroid', serial: 'emulator-5554' });
  expect(android?.after).toMatch(/debug builds/);
  expect(installStep(device({ kind: 'browsers', id: 'browsers' }))?.action).toBeNull();
  expect(installStep(device({ ready: false }))).toBeNull();
});

it('AC-4: shows a device seen on the network with its address, count and last call, and no install step', () => {
  const now = new Date('2026-12-13T10:05:00.000Z');
  const row = networkDeviceRow(
    {
      address: '192.168.1.20',
      name: 'iPhone',
      platform: 'ios',
      detail: 'iOS 18.1',
      firstSeen: '2026-12-13T09:50:00.000Z',
      lastSeen: '2026-12-13T10:01:00.000Z',
      requests: 12,
    },
    now,
  );
  expect(row).toMatchObject({ id: 'lan:192.168.1.20', kind: 'networkDevice', name: 'iPhone', host: null, trust: 'unknown', ready: true });
  expect(row.detail).toBe('iOS 18.1 · 192.168.1.20 · 12 requests, last 4 min ago');
  expect(deviceUrl(row, { scheme: 'https', port: 8556 }, '192.168.1.10')).toBe('https://192.168.1.10:8556');
  expect(installStep(row)).toBeNull();
  expect(seenAgo('2026-12-13T10:04:30.000Z', now)).toBe('just now');
  expect(seenAgo('2026-12-13T07:59:00.000Z', now)).toBe('2 h ago');
});
