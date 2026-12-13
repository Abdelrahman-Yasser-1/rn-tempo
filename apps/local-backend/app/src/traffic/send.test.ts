import { describe, expect, it } from 'vitest';

import type { EndpointDef } from '../api/types';
import { deliveryState, liveEndpoints, pushRequest, pushState, realtimeRequest, realtimeState, type Delivery } from './send';

const PUSH = { platform: 'fcm' as const, token: ' tok_123 ', title: 'Your order shipped', body: '', data: '{ "orderId": "ord_311" }', sandbox: true };
const delivery = (over: Partial<Delivery>): Delivery => ({ id: 'whd_1', webhookId: 'orders', event: 'webhook.test', status: 'pending', attempt: 0, attempts: [], ...over });

describe('send to app', () => {
  it('AC-D3-30: builds a push from the form, leaving empty words out, and refuses data that is not a JSON object', () => {
    expect(pushRequest(PUSH)).toEqual({ ok: true, body: { platform: 'fcm', token: 'tok_123', title: 'Your order shipped', data: { orderId: 'ord_311' } } });
    expect(pushRequest({ ...PUSH, platform: 'apns', data: '' })).toEqual({ ok: true, body: { platform: 'apns', token: 'tok_123', title: 'Your order shipped', sandbox: true } });
    expect(pushRequest({ ...PUSH, data: '[1, 2]' })).toEqual({ ok: false, problem: 'Data must be a JSON object.' });
    expect(pushRequest({ ...PUSH, data: '{ nope' })).toEqual({ ok: false, problem: 'Data must be a JSON object.' });
    expect(pushRequest({ ...PUSH, token: '  ' })).toMatchObject({ ok: false });
  });

  it('AC-D3-30: sends a realtime message as JSON when it is JSON, to one client or everyone, on WebSocket and server events only', () => {
    expect(realtimeRequest({ endpoint: 'ws', client: '', event: '', data: '{"qty":2}' })).toEqual({ data: { qty: 2 } });
    expect(realtimeRequest({ endpoint: 'ws', client: 'c1', event: ' cart.updated ', data: 'hello' })).toEqual({ data: 'hello', event: 'cart.updated', clientId: 'c1' });
    const endpoints = [
      { id: 'GET /ws', method: 'GET', path: '/ws', type: 'websocket' },
      { id: 'GET /events', method: 'GET', path: '/events', type: 'sse' },
      { id: 'POST /graphql', method: 'POST', path: '/graphql', type: 'graphql' },
      { id: 'GET /a', method: 'GET', path: '/a', type: 'static' },
    ] as EndpointDef[];
    expect(liveEndpoints(endpoints).map((endpoint) => endpoint.id)).toEqual(['GET /ws', 'GET /events']);
  });

  it('AC-D3-31: words each response from the target with a shape for its tone', () => {
    expect(pushState({ ok: true, status: 200 }, 'apns')).toEqual({ tone: 'healthy', text: 'accepted by APNs · 200' });
    expect(pushState({ ok: false, status: 400, reason: 'BadDeviceToken' }, 'apns')).toEqual({ tone: 'failed', text: 'refused · 400 · BadDeviceToken' });
    expect(deliveryState(undefined, 4)).toEqual({ tone: 'live', text: 'queued' });
    expect(deliveryState(delivery({}), 4)).toEqual({ tone: 'live', text: 'sending' });
    expect(deliveryState(delivery({ status: 'success', attempt: 1, attempts: [{ n: 1, ms: 41, code: 200 }] }), 4)).toEqual({ tone: 'healthy', text: '200 · 41 ms' });
    expect(deliveryState(delivery({ attempt: 2, attempts: [{ n: 1, ms: 9, code: 500 }, { n: 2, ms: 12, code: 500 }] }), 4)).toEqual({ tone: 'live', text: '500 · 12 ms · retrying 2 of 4' });
    expect(deliveryState(delivery({ status: 'failed', attempt: 1, attempts: [{ n: 1, ms: 3, error: 'Connection refused' }] }), 1)).toEqual({ tone: 'failed', text: 'Connection refused · gave up' });
    expect(realtimeState(2)).toEqual({ tone: 'healthy', text: 'sent to 2' });
    expect(realtimeState(0)).toEqual({ tone: 'failed', text: 'nobody connected' });
  });
});
