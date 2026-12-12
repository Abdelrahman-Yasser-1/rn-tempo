import { describe, expect, it } from 'vitest';

import type { RunnerHistoryEntry } from '../api/admin-api.gen';
import {
  EMPTY_FILTER,
  NO_ENVIRONMENT,
  bodyText,
  filterHistory,
  historyChoices,
  sentAt,
} from './history';

const checkout: RunnerHistoryEntry = {
  at: '2026-12-12T20:24:10Z',
  environment: 'Staging',
  status: 402,
  totalMs: 1204,
  request: {
    method: 'POST',
    url: '{{baseUrl}}/v1/checkout',
    headers: [],
    body: { kind: 'json', text: '{"cartId":"crt_77"}' },
  },
};
const products: RunnerHistoryEntry = {
  at: '2026-12-12T19:40:22Z',
  status: 200,
  totalMs: 11,
  request: { method: 'GET', url: '{{baseUrl}}/v1/products', headers: [] },
};
const health: RunnerHistoryEntry = {
  at: '2026-12-12T19:00:00Z',
  environment: 'Local',
  error: 'connect ECONNREFUSED',
  request: { method: 'GET', url: 'http://127.0.0.1:9/health', headers: [] },
};
const entries = [checkout, products, health];

describe('history', () => {
  it('filters by text over the URL and body, method, status and environment', () => {
    expect(filterHistory(entries, EMPTY_FILTER)).toHaveLength(3);
    expect(filterHistory(entries, { ...EMPTY_FILTER, text: 'CRT_77' })).toEqual([checkout]);
    expect(filterHistory(entries, { ...EMPTY_FILTER, text: 'products' })).toEqual([products]);
    expect(filterHistory(entries, { ...EMPTY_FILTER, method: 'GET' })).toHaveLength(2);
    expect(filterHistory(entries, { ...EMPTY_FILTER, status: 'errors' })).toEqual([checkout]);
    expect(filterHistory(entries, { ...EMPTY_FILTER, status: 'ok' })).toEqual([products]);
    expect(filterHistory(entries, { ...EMPTY_FILTER, status: 'none' })).toEqual([health]);
    expect(filterHistory(entries, { ...EMPTY_FILTER, environment: 'Local' })).toEqual([health]);
    expect(filterHistory(entries, { ...EMPTY_FILTER, environment: NO_ENVIRONMENT })).toEqual([
      products,
    ]);
  });

  it('lists the methods and environments used', () => {
    expect(historyChoices(entries)).toEqual({
      methods: ['GET', 'POST'],
      environments: ['Local', 'Staging'],
      withoutEnvironment: true,
    });
  });

  it('writes a body as text', () => {
    expect(bodyText(checkout.request)).toBe('{"cartId":"crt_77"}');
    expect(
      bodyText({
        method: 'POST',
        url: '/u',
        headers: [],
        body: {
          kind: 'form',
          fields: [
            { name: 'title', value: 'Lamp' },
            { name: 'photo', file: 'lamp.png' },
          ],
        },
      }),
    ).toBe('title: Lamp\nphoto: @lamp.png');
    expect(bodyText(products.request)).toBe('');
  });

  it('says when it was sent', () => {
    const now = new Date(2026, 11, 12, 22, 0, 0);
    expect(sentAt(new Date(2026, 11, 11, 9, 0, 0).toISOString(), now)).toBe('Yesterday');
    expect(sentAt(new Date(2026, 11, 12, 21, 5, 9).toISOString(), now)).toMatch(/21|9/);
    expect(sentAt(new Date(2026, 10, 2, 9, 0, 0).toISOString(), now)).toBe(
      new Date(2026, 10, 2, 9, 0, 0).toLocaleDateString(),
    );
  });
});
