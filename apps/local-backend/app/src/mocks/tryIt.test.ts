import { describe, expect, it } from 'vitest';

import type { EndpointDef, RequestEntry } from '../api/types';
import { buildRequest, curlOf, draftFor, forRoute, scenarioFromResponse, sentEntry, suggestedName, withScenario } from './tryIt';

const checkout: EndpointDef = {
  id: 'post.checkout',
  type: 'static',
  method: 'POST',
  path: '/carts/:cartId/checkout',
  status: 201,
  auth: 'bearer',
  scenarios: { declined: { status: 402, body: { error: 'card_declined' } } },
  request: {
    params: { type: 'object', properties: { cartId: { type: 'string', example: 'crt_77' } } },
    query: { type: 'object', properties: { currency: { type: 'string', example: 'EGP' }, coupon: { type: 'string' } }, required: ['currency'] },
    headers: [{ name: 'Idempotency-Key', required: true, example: 'c0ffee-02' }, { name: 'X-Debug' }],
    example: { cardNumber: '4000' },
  },
};

const logged = (id: number, method: string, url: string, extra: Partial<RequestEntry> = {}): RequestEntry => ({
  id,
  at: '2026-12-13T10:00:00.000Z',
  method,
  url,
  status: 200,
  ms: 3,
  req: { headers: {}, body: undefined },
  res: { headers: {}, body: undefined },
  ...extra,
});

describe('Try it requests', () => {
  it('AC-D1-44: the first draft comes from the Request definition: path params, base path, query, headers and example body', () => {
    const draft = draftFor(checkout, '/api');
    expect(draft.method).toBe('POST');
    expect(draft.path).toBe('/api/carts/crt_77/checkout');
    expect(draft.query.map((row) => [row.key, row.value, row.enabled])).toEqual([
      ['currency', 'EGP', true],
      ['coupon', '', false],
    ]);
    expect(draft.headers.map((row) => [row.key, row.value, row.enabled, row.description])).toEqual([
      ['Idempotency-Key', 'c0ffee-02', true, 'Required'],
      ['X-Debug', '', false, ''],
      ['Content-Type', 'application/json', true, ''],
    ]);
    expect(JSON.parse(draft.body)).toEqual({ cardNumber: '4000' });
    const list = draftFor({ id: 'get.items', type: 'crud', method: 'GET', path: '/items/:id', collection: 'items', action: 'get' }, undefined);
    expect([list.path, list.body, list.headers]).toEqual(['/items/:id', '', []]);
  });

  it('AC-D1-45: builds the request the engine sends, with the Act as token, and names the headers Try it leaves out', () => {
    const draft = draftFor(checkout, '/api');
    draft.headers.push({ id: 'typed', enabled: true, key: 'Authorization', value: 'Bearer typed', description: '' });
    const signedIn = buildRequest(draft, 'test.access.token.for.emily');
    expect(signedIn.request).toEqual({
      method: 'POST',
      path: '/api/carts/crt_77/checkout?currency=EGP',
      headers: [
        ['Content-Type', 'application/json'],
        ['Authorization', 'Bearer test.access.token.for.emily'],
      ],
      body: draft.body,
    });
    expect(signedIn.path).toBe('/api/carts/crt_77/checkout');
    expect(signedIn.leftOut).toEqual(['Idempotency-Key']);
    const typed = buildRequest(draft, null);
    expect(typed.request.headers).toContainEqual(['Authorization', 'Bearer typed']);
    expect(curlOf(signedIn, 'https://localhost:8556/')).toBe(
      `curl -X POST 'https://localhost:8556/api/carts/crt_77/checkout?currency=EGP' -H 'Idempotency-Key: c0ffee-02' -H 'Content-Type: application/json' ` +
        `-H 'Authorization: Bearer test.access.token.for.emily' --data '${draft.body}'`,
    );
    const get = buildRequest({ ...draft, method: 'GET', headers: [] }, null);
    expect([get.request.body, get.request.headers]).toEqual([null, []]);
    expect(buildRequest({ ...draft, headers: [], body: '{"a":1}' }, null).request.headers).toEqual([['Content-Type', 'application/json']]);
  });

  it('AC-D1-46: finds the log entry of the request sent and the requests that reached the route', () => {
    const matches = forRoute(checkout, '/api');
    expect(matches(logged(1, 'POST', '/api/carts/crt_1/checkout?currency=EGP'))).toBe(true);
    expect(matches(logged(2, 'POST', '/api/carts/crt_1/checkout/'))).toBe(true);
    expect(matches(logged(3, 'GET', '/api/carts/crt_1/checkout'))).toBe(false);
    expect(matches(logged(4, 'POST', '/api/carts/a/b/checkout'))).toBe(false);
    expect(matches(logged(5, 'POST', '/carts/crt_1/checkout'))).toBe(false);
    const entries = [logged(7, 'POST', '/api/x?currency=EGP'), logged(9, 'POST', '/api/x?currency=USD'), logged(8, 'GET', '/api/x')];
    expect(sentEntry(entries, 6, 'POST', '/api/x')?.id).toBe(9);
    expect(sentEntry(entries, 9, 'POST', '/api/x')).toBeUndefined();
  });

  it('AC-D1-47: turns a response into a new scenario of the route, keeping its JSON body and own headers', () => {
    const entry = logged(3, 'POST', '/api/carts/crt_77/checkout', {
      scenario: 'declined',
      matchedBy: 'when',
      res: { headers: { 'content-type': 'application/json', 'x-request-id': 'r1', 'x-session': '[REDACTED]', date: 'today' }, body: undefined },
    });
    const names = Object.keys(checkout.scenarios ?? {});
    expect(suggestedName(402, entry, names)).toBe('declinedCopy');
    expect(suggestedName(402, undefined, [...names, 'status402'])).toBe('status4022');
    const made = scenarioFromResponse({ status: 402, body: '{"error":"card_declined"}' }, entry, 'declinedAgain', names);
    expect(made).toEqual({ scenario: { status: 402, body: { error: 'card_declined' }, headers: { 'x-request-id': 'r1' } } });
    if ('scenario' in made) {
      const next = withScenario(checkout, 'declinedAgain', made.scenario);
      expect(Object.keys(next.scenarios ?? {})).toEqual(['declined', 'declinedAgain']);
      expect(next).toMatchObject({ id: 'post.checkout', status: 201, request: checkout.request });
    }
    expect(scenarioFromResponse({ status: 204, body: '' }, undefined, 'empty', names)).toEqual({ scenario: { status: 204 } });
    expect(scenarioFromResponse({ status: 200, body: '<html>' }, undefined, 'page', names)).toEqual({ error: 'This response body is not JSON, and a scenario sends JSON.' });
    expect(scenarioFromResponse({ status: 200, body: '{}' }, undefined, 'declined', names)).toEqual({ error: 'This route already has a scenario named "declined".' });
    expect(scenarioFromResponse({ status: 200, body: '{}' }, undefined, ' ', names)).toEqual({ error: 'A scenario needs a name.' });
  });
});
