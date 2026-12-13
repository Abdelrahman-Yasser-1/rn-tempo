import { afterEach, expect, it, vi } from 'vitest';
import type { RequestEvent } from '../api/types';
import { makeApi } from '../test/fakeApi';
import { flagForAdmin, markUsed, OWN_REQUEST_MS, readUsage, withUsage } from './usage';

afterEach(() => { localStorage.clear(); });
const put = (path: string, body?: unknown) => ({ method: 'PUT' as const, path, ...(body === undefined ? {} : { body: JSON.stringify(body) }) });

it('AC-8: J4 maps admin calls to the feature they use', () => {
  expect(flagForAdmin(put('/scenarios/getProducts', { scenario: 'empty' }))).toBe('switch-scenario');
  expect(flagForAdmin(put('/runner/request?path=Shop%2FSearch', { request: {} }))).toBe('save-collection');
  expect(flagForAdmin(put('/runner/request?path=a', { request: {}, checks: [{ kind: 'status' }] }))).toBe('add-test');
  expect(flagForAdmin(put('/runner/environments/QA', { variables: [{ name: 'token', secret: true }] }))).toBe('env-secret');
  expect(flagForAdmin(put('/runner/environments/QA', { variables: [{ name: 'host' }] }))).toBeNull();
  expect(flagForAdmin(put('/settings/faults', { faults: { offline: true } }))).toBe('simulate-offline');
  expect(flagForAdmin(put('/settings/faults', { faults: { fail: true } }))).toBeNull();
  expect(flagForAdmin(put('/definition', { name: 'shop', faults: { offline: true } }))).toBe('simulate-offline');
  expect(flagForAdmin({ method: 'GET', path: '/openapi' })).toBe('export-openapi');
  expect(flagForAdmin({ method: 'POST', path: '/snapshots/s1/restore' })).toBe('snapshot');
  expect(flagForAdmin({ method: 'GET', path: '/endpoints' })).toBeNull();
});

it('AC-8: J4 records only calls that succeeded, and keeps flags on this computer', async () => {
  const admin = vi.fn().mockResolvedValueOnce({ status: 500, body: '', ms: 1, contentType: null }).mockResolvedValue({ status: 200, body: '{}', ms: 1, contentType: null });
  const api = withUsage(makeApi({ admin }));
  await api.admin('/b', put('/scenarios/x', {}));
  expect(readUsage().has('switch-scenario')).toBe(false);
  await api.admin('/b', put('/scenarios/x', {}));
  expect([...readUsage()]).toEqual(['switch-scenario']);
  expect(localStorage.getItem('mockyard.usage')).toBe('["switch-scenario"]');
});

it('AC-8: J4 counts a request as "connect your app" only when the app did not send it itself', async () => {
  let clock = 1000;
  let emit: (event: RequestEvent) => void = () => undefined;
  const base = makeApi({
    onRequest: (handler) => { emit = handler; return Promise.resolve(() => undefined); },
    tryIt: () => Promise.resolve({ status: 200, body: '', ms: 1, contentType: null }),
  });
  const api = withUsage(base, () => clock);
  const seen = vi.fn();
  await api.onRequest(seen);
  const event = { backend: '/b', entry: { id: 1, at: '', method: 'GET', url: '/x', status: 200, ms: 1, req: {}, res: {} } } as RequestEvent;
  await api.tryIt('/b', { method: 'GET', path: '/x' });
  emit(event);
  expect(readUsage().has('connect-app')).toBe(false);
  emit({ ...event, entry: { ...event.entry, source: 'shared' } });
  clock += OWN_REQUEST_MS + 1;
  emit({ ...event, entry: { ...event.entry, source: 'shared' } });
  expect(readUsage().has('connect-app')).toBe(false);
  emit(event);
  expect(readUsage().has('connect-app')).toBe(true);
  expect(seen).toHaveBeenCalledTimes(4);
  markUsed('connect-app');
  expect(JSON.parse(localStorage.getItem('mockyard.usage') ?? '[]')).toEqual(['send-request', 'connect-app']);
});
