import type { IncomingMessage } from 'node:http';

import { afterEach, describe, expect, it } from 'vitest';

import { describeAgent, isLanAddress, MAX_NETWORK_DEVICES, NetworkClients, plainAddress } from '../src/network-clients.ts';
import { ADMIN_ROLE_TABLE } from '../src/roles.ts';
import type { BackendInput } from '../src/schema.ts';
import { toCtx } from '../src/server.ts';
import type { NetworkDeviceList } from '../src/shared/admin-api.ts';

import { serve, stopAll } from './helpers.ts';

afterEach(async () => {
  await stopAll();
});

const AT = new Date('2026-12-13T10:00:00.000Z');
const later = (minutes: number): Date => new Date(AT.getTime() + minutes * 60_000);
const IPHONE = 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.1 Mobile/15E148 Safari/604.1';
const PIXEL = 'Dalvik/2.1.0 (Linux; U; Android 15; Pixel 8 Build/AP4A.250105.002)';
const clients = (own: string[] = []): NetworkClients => new NetworkClients(() => new Set(own));

describe('T17.F1 devices on the network: addresses', () => {
  it('AC-1: counts private, link-local and unique local addresses, and not loopback or public ones', () => {
    for (const address of ['10.0.0.5', '172.16.0.1', '172.31.255.9', '192.168.1.20', '169.254.3.4', '::ffff:192.168.1.20', 'fd12:3456::1', 'fe80::1%en0']) expect(isLanAddress(address), address).toBe(true);
    for (const address of ['127.0.0.1', '::1', '::ffff:127.0.0.1', '8.8.8.8', '172.32.0.1', '2001:db8::1', 'unknown', '']) expect(isLanAddress(address), address).toBe(false);
    expect(plainAddress('::FFFF:192.168.1.20')).toBe('192.168.1.20');
    expect(plainAddress('fe80::1%en0')).toBe('fe80::1');
  });
});

describe('T17.F1 devices on the network: what the User-Agent says', () => {
  it('AC-2: names phones, apps and computers, and falls back to a plain label', () => {
    expect(describeAgent(IPHONE)).toEqual({ name: 'iPhone', platform: 'ios', detail: 'iOS 18.1' });
    expect(describeAgent('Mozilla/5.0 (iPad; CPU OS 17_4 like Mac OS X)')).toEqual({ name: 'iPad', platform: 'ios', detail: 'iOS 17.4' });
    expect(describeAgent(PIXEL)).toEqual({ name: 'Pixel 8', platform: 'android', detail: 'Android 15' });
    expect(describeAgent('Mozilla/5.0 (Linux; Android 10; K) AppleWebKit/537.36 Chrome/131.0 Mobile Safari/537.36')).toEqual({ name: 'Android device', platform: 'android', detail: 'Android 10' });
    expect(describeAgent('okhttp/4.12.0')).toEqual({ name: 'Android device', platform: 'android', detail: 'App (OkHttp)' });
    expect(describeAgent('Shop%20App/1 CFNetwork/1568.100.1 Darwin/24.0.0')).toEqual({ name: 'Apple device', platform: 'ios', detail: 'App: Shop App' });
    expect(describeAgent('Dart/3.5 (dart:io)')).toEqual({ name: 'Device', platform: 'other', detail: 'Flutter app' });
    expect(describeAgent('Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7)')).toEqual({ name: 'Mac', platform: 'other', detail: 'Browser' });
    expect(describeAgent('curl/8.7.1')).toEqual({ name: 'Device', platform: 'other', detail: 'curl/8.7.1' });
    expect(describeAgent(undefined)).toEqual({ name: 'Device', platform: 'other', detail: null });
    expect(describeAgent(`${'x'.repeat(100)}\n/1`).detail).toHaveLength(40);
  });
});

describe('T17.F1 devices on the network: the list', () => {
  it('AC-3: keeps one row per address with its count, the most recent first, and leaves out this computer', () => {
    const seen = clients(['192.168.1.10']);
    expect(seen.see('192.168.1.10', IPHONE, AT)).toBe(false);
    expect(seen.see('127.0.0.1', IPHONE, AT)).toBe(false);
    expect(seen.see('::ffff:192.168.1.20', IPHONE, AT)).toBe(true);
    expect(seen.see('192.168.1.30', PIXEL, later(1))).toBe(true);
    seen.see('192.168.1.20', IPHONE, later(2));
    expect(seen.list(later(2))).toEqual([
      { address: '192.168.1.20', name: 'iPhone', platform: 'ios', detail: 'iOS 18.1', firstSeen: AT.toISOString(), lastSeen: later(2).toISOString(), requests: 2 },
      { address: '192.168.1.30', name: 'Pixel 8', platform: 'android', detail: 'Android 15', firstSeen: later(1).toISOString(), lastSeen: later(1).toISOString(), requests: 1 },
    ]);
  });

  it('AC-4: keeps the more telling name when an app and a browser on one phone both call', () => {
    const seen = clients();
    seen.see('192.168.1.20', IPHONE, AT);
    seen.see('192.168.1.20', 'Shop/1 CFNetwork/1568 Darwin/24.0.0', later(1));
    expect(seen.list(later(1))[0]).toMatchObject({ name: 'iPhone', detail: 'iOS 18.1', requests: 2 });
    seen.see('192.168.1.21', 'okhttp/4.12.0', AT);
    seen.see('192.168.1.21', PIXEL, later(1));
    expect(seen.list(later(1)).find((device) => device.address === '192.168.1.21')).toMatchObject({ name: 'Pixel 8' });
  });

  it('AC-5: forgets a device an hour after its last request, and keeps at most 50', () => {
    const seen = clients();
    seen.see('192.168.1.20', IPHONE, AT);
    expect(seen.list(later(59))).toHaveLength(1);
    expect(seen.list(later(61))).toEqual([]);
    for (let n = 0; n < MAX_NETWORK_DEVICES + 5; n += 1) seen.see(`10.0.0.${String(n + 1)}`, undefined, later(n / 100));
    const list = seen.list(later(1));
    expect(list).toHaveLength(MAX_NETWORK_DEVICES);
    expect(list.some((device) => device.address === '10.0.0.1')).toBe(false);
  });
});

describe('T17.F1 devices on the network: the engine and the admin route', () => {
  const definition = { name: 'devices', endpoints: [{ id: 'get.hello', type: 'static', method: 'GET', path: '/hello', body: { hi: 'there' } }] } as BackendInput;
  const request = (agent: string): IncomingMessage => ({ method: 'GET', url: '/hello', headers: { host: 'shop.test', 'user-agent': agent }, socket: {} }) as unknown as IncomingMessage;

  it('AC-6: lists a phone that called over the network, not loopback or share-link calls, for viewers', async () => {
    const { backend, url } = await serve(definition);
    expect((await fetch(`${url}/hello`)).status).toBe(200);
    await backend.engine.handle(toCtx(request(IPHONE), '', 'http', '192.168.1.20'));
    await backend.engine.handle({ ...toCtx(request(PIXEL), '', 'http', '192.168.1.30'), source: 'shared' });
    const reply = await fetch(`http://127.0.0.1:${String(backend.admin.port)}/__admin/devices/network`, { headers: { authorization: `Bearer ${backend.admin.token}` } });
    expect(reply.status).toBe(200);
    const list = (await reply.json()) as NetworkDeviceList;
    expect(list.windowMinutes).toBe(60);
    expect(list.devices).toEqual([expect.objectContaining({ address: '192.168.1.20', name: 'iPhone', requests: 1 })]);
    expect(ADMIN_ROLE_TABLE['GET /devices/network']).toBe('viewer');
  });
});
