import { describe, expect, it } from 'vitest';

import type { RequestEntry } from '../api/types';
import { clock, filterTraffic, lastHour, lastHourLine, MINUTE, NO_TRAFFIC_FILTERS, servedBy, statusGroup, toHar } from './traffic';

const at = (minutesAgo: number, now: number): string => new Date(now - minutesAgo * MINUTE).toISOString();
const entry = (over: Partial<RequestEntry> = {}): RequestEntry => ({
  id: 1,
  at: '2026-12-13T20:31:05.000Z',
  method: 'GET',
  url: '/v1/products?page=2',
  status: 200,
  ms: 38,
  matchedBy: 'normal',
  req: { headers: { 'x-trace': 'abc' } },
  res: { body: { ok: true } },
  ...over,
});

describe('servedBy', () => {
  it('AC-D3-1: names who served each request: Mock, Passthrough, Captured or No route', () => {
    expect(servedBy(entry())).toBe('mock');
    expect(servedBy(entry({ proxied: true, matchedBy: undefined }))).toBe('passthrough');
    expect(servedBy(entry({ req: { body: '[120 bytes captured by the inbox]' } }))).toBe('captured');
    expect(servedBy(entry({ matchedBy: undefined, status: 404 }))).toBe('none');
    expect(servedBy(entry({ matchedBy: undefined, status: 405 }))).toBe('none');
    // A CRUD endpoint that found no row still had a route.
    expect(servedBy(entry({ status: 404 }))).toBe('mock');
  });

  it('AC-D3-1: groups a closed connection apart from the status classes', () => {
    expect(statusGroup(0)).toBe('closed');
    expect(statusGroup(201)).toBe('2xx');
    expect(statusGroup(402)).toBe('4xx');
  });
});

describe('filterTraffic', () => {
  const list = [
    entry({ id: 1, url: '/v1/cart' }),
    entry({ id: 2, method: 'POST', url: '/v1/checkout', status: 402, req: { headers: {}, body: { coupon: 'WINTER' } } }),
    entry({ id: 3, url: '/v1/search', proxied: true, matchedBy: undefined }),
    entry({ id: 4, url: '/v1/missing', status: 404, matchedBy: undefined, at: '2026-12-13T20:35:00.000Z' }),
  ];
  const ids = (filters: Partial<typeof NO_TRAFFIC_FILTERS>) => filterTraffic(list, { ...NO_TRAFFIC_FILTERS, ...filters }).map((item) => item.id);

  it('AC-D3-2: filters by source, status, text in the method, path, headers and bodies, and minute', () => {
    expect(ids({})).toEqual([1, 2, 3, 4]);
    expect(ids({ source: 'passthrough' })).toEqual([3]);
    expect(ids({ source: 'none' })).toEqual([4]);
    expect(ids({ status: '4xx' })).toEqual([2, 4]);
    expect(ids({ text: 'winter' })).toEqual([2]);
    expect(ids({ text: 'post /v1' })).toEqual([2]);
    expect(ids({ text: 'X-TRACE' })).toEqual([1, 3, 4]);
    expect(ids({ minute: Date.parse('2026-12-13T20:35:00.000Z') })).toEqual([4]);
  });
});

describe('lastHour', () => {
  it('AC-D3-3: counts requests per minute over the last hour, errors apart, with the peak', () => {
    const now = new Date(2026, 11, 13, 22, 41, 30).getTime();
    const hour = lastHour(
      [
        entry({ at: at(0, now) }),
        entry({ at: at(10, now), status: 500 }),
        entry({ at: at(10, now) }),
        entry({ at: at(10, now), status: 0 }),
        entry({ at: at(61, now) }),
      ],
      now,
    );
    expect(hour.bars).toHaveLength(60);
    expect(hour.total).toBe(4);
    expect(hour.errors).toBe(2);
    expect(hour.peak?.total).toBe(3);
    expect(clock(hour.peak?.start ?? 0)).toBe('22:31');
    expect(hour.bars.at(-1)?.total).toBe(1);
    expect(lastHourLine(hour)).toBe('4 in the last hour · peak 3 at 22:31 · 2 errors');
    expect(lastHourLine(lastHour([], now))).toBe('No requests in the last hour');
  });
});

describe('toHar', () => {
  it('AC-D3-4: writes HAR 1.2 with absolute URLs, the query, request headers and both bodies', () => {
    const har = JSON.parse(
      toHar([entry({ method: 'POST', req: { headers: { 'content-type': 'application/json' }, body: { qty: 2 } }, res: { body: { id: 7 } } })], 'https://localhost:4401'),
    ) as { log: { version: string; entries: { request: { url: string; headers: unknown; queryString: unknown; postData: { text: string } }; response: { status: number; content: { text: string } }; comment: string }[] } };
    expect(har.log.version).toBe('1.2');
    const [first] = har.log.entries;
    expect(first?.request.url).toBe('https://localhost:4401/v1/products?page=2');
    expect(first?.request.headers).toEqual([{ name: 'content-type', value: 'application/json' }]);
    expect(first?.request.queryString).toEqual([{ name: 'page', value: '2' }]);
    expect(first?.request.postData.text).toBe('{"qty":2}');
    expect(first?.response.status).toBe(200);
    expect(first?.response.content.text).toBe('{"id":7}');
    expect(first?.comment).toBe('Mock');
  });
});
