import { describe, expect, it } from 'vitest';

import type { EndpointDef, RequestEntry } from '../api/types';
import { checkedParts, checkedWords, strictness, violationsOf, whereOf, withStrict } from './checks';

const route: EndpointDef = {
  id: 'post.checkout',
  type: 'static',
  method: 'POST',
  path: '/checkout',
  request: { body: { type: 'object' }, headers: [{ name: 'Idempotency-Key', required: true }, { name: 'X-Note' }] },
};

const entry = (patch: Partial<RequestEntry>): RequestEntry => ({ id: 4, at: '2026-12-13T10:00:00Z', method: 'POST', url: '/checkout', status: 200, ms: 3, req: {}, res: {}, ...patch });

describe('Checks helpers', () => {
  it('AC-D1-60: names what a route checks, and nothing for a route the linked file does not describe', () => {
    const checked = checkedParts(route);
    expect(checked).toEqual({ params: false, query: false, body: true, headers: ['Idempotency-Key'] });
    expect(checked === null ? '' : checkedWords(checked)).toBe('body and 1 required header');
    expect(checkedWords({ params: true, query: true, body: true, headers: ['A', 'B'] })).toBe('path params, query, body and 2 required headers');
    expect(checkedParts({ id: 'x', type: 'static', method: 'GET', path: '/x' })).toBeNull();
    expect(checkedParts({ id: 'y', type: 'crud', method: 'GET', path: '/y', collection: 'products', action: 'list' })).toBeNull();
  });

  it('AC-D1-61: Strict follows the route, then the backend, then log, and can go back to the backend', () => {
    expect(strictness(route, {})).toEqual({ schemas: 'log', headers: 'log', ownSetting: false });
    expect(strictness(route, { invalidRequests: 'reject' })).toEqual({ schemas: 'reject', headers: 'log', ownSetting: false });
    const strict = withStrict(route, 'reject');
    expect(strict.type === 'static' ? strict.request : undefined).toMatchObject({ invalidRequests: 'reject', missingHeaders: 'reject', body: { type: 'object' } });
    expect(strictness(strict, { invalidRequests: 'log' })).toEqual({ schemas: 'reject', headers: 'reject', ownSetting: true });
    expect(strictness(withStrict(strict, 'inherit'), { missingHeaders: 'reject' })).toEqual({ schemas: 'log', headers: 'reject', ownSetting: false });
  });

  it('AC-D1-62: reads the violations of a logged request, let through or refused with 400', () => {
    expect(whereOf('body.card.number')).toBe('body $.card.number');
    expect(whereOf('headers.Idempotency-Key')).toBe('header Idempotency-Key');
    expect(whereOf('params.id')).toBe('path :id');
    expect(whereOf('query.limit')).toBe('query limit');
    expect(whereOf('body')).toBe('body');
    const logged = violationsOf(entry({ missingHeaders: ['Idempotency-Key'], requestIssues: [{ path: 'body.cartId', message: 'Required' }] }));
    expect(logged.map((item) => [item.where, item.problem])).toEqual([
      ['header Idempotency-Key', 'This header is required.'],
      ['body $.cartId', 'Required'],
    ]);
    const refused = entry({
      status: 400,
      res: { headers: { 'content-type': 'application/problem+json' }, body: { status: 400, errors: [{ path: 'body.card.number', message: 'Expected string' }] } },
    });
    expect(violationsOf(refused).map((item) => item.where)).toEqual(['body $.card.number']);
    // A scenario of the route that responds 400 with its own body is not a violation.
    expect(violationsOf(entry({ status: 400, res: { headers: { 'content-type': 'application/json' }, body: { errors: [{ path: 'a', message: 'b' }] } } }))).toEqual([]);
    expect(violationsOf(entry({}))).toEqual([]);
  });
});
