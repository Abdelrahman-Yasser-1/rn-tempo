import { describe, expect, it } from 'vitest';

import type { EndpointDef } from '../api/types';
import {
  canonical,
  crudPreview,
  draftOf,
  itemOf,
  moveItem,
  presetsFor,
  renameItem,
  responseProblems,
  savedKey,
  scenarioOf,
  withResponses,
  type ResponsesDraft,
} from './responses';

const checkout: EndpointDef = {
  id: 'post.checkout',
  type: 'static',
  method: 'POST',
  path: '/checkout',
  status: 200,
  headers: { 'x-shop': 'acme' },
  body: { ok: true },
  scenarios: {
    card_declined: {
      when: [{ part: 'body', name: '$.card.number', test: 'equals', value: '4000 0000 0000 0002' }],
      status: 402,
      delayMs: 120,
      body: { error: 'card_declined' },
      headers: { 'Retry-After': '0' },
      then: { scenario: 'slow_bank', after: 1 },
    },
    no_auth: { when: [{ part: 'header', name: 'authorization', test: 'missing' }], status: 401, description: 'Not signed in', schema: { type: 'object' } },
    slow_bank: { delayMs: 4000 },
  },
};

const products: EndpointDef = { id: 'get.products', type: 'crud', method: 'GET', path: '/products', collection: 'products', action: 'list', hiddenFields: ['secret'] };

const edit = (draft: ResponsesDraft, change: Partial<ResponsesDraft>): ResponsesDraft => ({ ...draft, ...change });

describe('Responses draft', () => {
  it('AC-D1-30: an unchanged draft writes the route back as it was, scenarios in their order', () => {
    expect(withResponses(checkout, draftOf(checkout))).toEqual(checkout);
    expect(Object.keys(withResponses(checkout, draftOf(checkout)).scenarios ?? {})).toEqual(['card_declined', 'no_auth', 'slow_bank']);
    expect(withResponses(products, draftOf(products))).toEqual(products);
    const bare: EndpointDef = { id: 'get.ping', type: 'handler', method: 'GET', path: '/ping', file: 'handlers/ping.js' };
    expect(withResponses(bare, draftOf(bare))).toEqual(bare);
    expect(canonical(draftOf(checkout))).toBe(canonical(draftOf(checkout)));
  });

  it('AC-D1-31: names, statuses, delays, bodies, headers, conditions and hand-overs are checked before saving', () => {
    const draft = draftOf(checkout);
    const [declined, noAuth, slow] = draft.items;
    if (declined === undefined || noAuth === undefined || slow === undefined) throw new Error('fixture');
    const problems = (items: ResponsesDraft['items']) => responseProblems(edit(draft, { items }), checkout);
    expect(problems(draft.items)).toEqual([]);
    expect(problems([declined, { ...noAuth, name: 'card_declined' }, slow])[0]).toBe('card_declined: two scenarios are named "card_declined".');
    expect(problems([{ ...declined, name: '404' }, noAuth, slow])[0]).toMatch(/digits alone/);
    expect(problems([declined, { ...noAuth, status: '' }, slow])).toEqual(['no_auth: a response without a body needs a status from 100 to 599.']);
    expect(problems([{ ...declined, bodyText: '{"error":' }, noAuth, slow])).toEqual(['card_declined: the body is not valid JSON.']);
    expect(problems([{ ...declined, delay: '70000' }, noAuth, slow])[0]).toMatch(/delay is a number of milliseconds up to 60,000/);
    expect(problems([{ ...declined, when: [{ key: 'c', part: 'body', name: 'card', test: 'equals', value: 'x' }] }, noAuth, slow])[0]).toMatch(/"card" is not a JSON path/);
    expect(problems([{ ...declined, when: [{ key: 'c', part: 'query', name: 'q', test: 'contains', value: '' }] }, noAuth, slow])[0]).toMatch(/the "contains" test on q needs a value/);
    expect(problems([{ ...declined, headers: [{ id: 'h', enabled: true, key: 'bad header', value: '1', description: '' }] }, noAuth, slow])[0]).toMatch(/"bad header" is not a header name/);
    expect(problems([declined, noAuth])).toEqual(['card_declined: "Then" names "slow_bank", which is not a scenario.']);
    const owned = edit(draftOf(products), { crud: { listShape: 'dummyjson', ownerField: 'ownerId', searchFields: null } });
    expect(responseProblems(owned, products)).toEqual(['Normal: an owner field needs sign-in; turn on Needs sign-in in Request first.']);
    expect(responseProblems(owned, { ...products, auth: 'bearer' })).toEqual([]);
  });

  it('AC-D1-32: Add scenario offers the built-ins, an empty list shaped like the route, Slow and a blank one, each with a free name', () => {
    const presets = presetsFor(products, 'paged');
    expect(presets.map((preset) => preset.label)).toEqual([
      'Not found · 404',
      'Server error · 500',
      'Unauthorized · 401',
      'Forbidden · 403',
      'Rate limited · 429',
      'Unavailable · 503',
      'Empty list · 200',
      'Slow · 3000 ms',
      'Blank scenario',
    ]);
    const made = (id: string, names: string[] = []) => presets.find((preset) => preset.id === id)?.make(names);
    const notFound = made('notFound', ['notFound']);
    expect(notFound?.name).toBe('notFound2');
    expect(notFound === undefined ? null : scenarioOf(notFound)).toEqual({ status: 404 });
    const empty = made('emptyList');
    expect(empty === undefined ? null : scenarioOf(empty)).toEqual({ status: 200, body: { items: [], total: 0, page: 1, pageSize: 30 } });
    const slow = made('slow');
    expect(slow === undefined ? null : scenarioOf(slow)).toEqual({ delayMs: 3000 });
    expect(presetsFor(checkout).map((preset) => preset.id)).not.toContain('emptyList');
  });

  it('AC-D1-33: moving keeps every scenario, and renaming follows the hand-overs that named it', () => {
    const { items } = draftOf(checkout);
    expect(moveItem(items, 2, -1).map((item) => item.name)).toEqual(['card_declined', 'slow_bank', 'no_auth']);
    expect(moveItem(items, 0, -1).map((item) => item.name)).toEqual(['card_declined', 'no_auth', 'slow_bank']);
    const renamed = renameItem(items, savedKey('slow_bank'), 'bank_slow');
    expect(renamed.map((item) => item.name)).toEqual(['card_declined', 'no_auth', 'bank_slow']);
    expect(renamed[0]?.then?.scenario).toBe('bank_slow');
    expect(itemOf('k', 'x', { status: 204 }).body).toBe('none');
    expect(itemOf('k', 'x', { delayMs: 10 }).body).toBe('normal');
  });

  it('AC-D1-34: the Normal preview shapes the current rows like the route and leaves hidden fields out', () => {
    const rows = [{ id: 1, name: 'Lamp', secret: 's' }];
    expect(crudPreview(products, rows, 9, 'dummyjson')).toEqual({ products: [{ id: 1, name: 'Lamp' }], total: 9, skip: 0, limit: 1 });
    expect(crudPreview(products, rows, 9, 'paged')).toEqual({ items: [{ id: 1, name: 'Lamp' }], total: 9, page: 1, pageSize: 30 });
    expect(crudPreview({ ...products, action: 'get' }, rows, 9, 'dummyjson')).toEqual({ id: 1, name: 'Lamp' });
  });
});
