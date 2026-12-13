import { describe, expect, it } from 'vitest';

import type { EndpointDef } from '../api/types';
import { collectionRows, headerProblem, headerRows, paramRows, parseExample, pathParams, schemaRows, withDraft } from './request';

const query = { type: 'object', properties: { currency: { type: 'string', example: 'EGP' } }, required: ['currency'] };
const fixed: EndpointDef = {
  id: 'post.cart',
  type: 'static',
  method: 'POST',
  path: '/carts/:cartId/items/:itemId',
  status: 201,
  request: {
    params: { type: 'object', properties: { cartId: { type: 'integer', minimum: 1 } } },
    query,
    body: { type: 'object' },
    headers: [{ name: 'Idempotency-Key', required: true, example: 'c0ffee-01' }, { name: 'x-tenant', required: false }],
    example: { quantity: 2 },
  },
};

describe('the Request tab helpers', () => {
  it('AC-D1-20: reads the path params from :name segments, typed by the params schema', () => {
    expect(pathParams('/a/:id/b/:id/:slug_2')).toEqual(['id', 'slug_2']);
    expect(paramRows(fixed)).toEqual([
      { name: 'cartId', type: 'integer ≥ 1', required: true },
      { name: 'itemId', type: 'string', required: true },
    ]);
  });

  it('AC-D1-21: lists query params with their type, example and Required', () => {
    expect(schemaRows(query)).toEqual([
      { name: 'currency', type: 'string', required: true, example: 'EGP' },
    ]);
    expect(schemaRows(undefined)).toEqual([]);
  });

  it('AC-D1-22: takes a crud body from the collection, with nothing required on PATCH', () => {
    const collection = {
      name: 'cart_items',
      fields: [
        { name: 'productId', type: 'relation' as const, relationTo: 'products', required: true },
        { name: 'quantity', type: 'number' as const, required: true, default: 1 },
        { name: 'size', type: 'enum' as const, enumValues: ['s', 'm'] },
      ],
    };
    const create: EndpointDef = { id: 'c', type: 'crud', method: 'POST', path: '/cart', collection: 'cart_items', action: 'create' };
    expect(collectionRows(create, collection)).toEqual([
      { name: 'productId', type: 'relation → products', required: true },
      { name: 'quantity', type: 'number', required: false },
      { name: 'size', type: 'one of s, m', required: false },
    ]);
    expect(collectionRows({ ...create, method: 'PATCH', action: 'update' }, collection).some((row) => row.required)).toBe(false);
    expect(collectionRows({ ...create, method: 'GET', action: 'list' }, collection)).toEqual([]);
  });

  it('AC-D1-23: checks header names and the example body', () => {
    const rows = headerRows(fixed);
    expect(rows.map((row) => [row.name, row.example, row.required])).toEqual([
      ['Idempotency-Key', 'c0ffee-01', true],
      ['x-tenant', '', false],
    ]);
    expect(headerProblem(rows, true)).toBeNull();
    expect(headerProblem([...rows, { key: 'n', name: 'X-TENANT', example: '', required: false }], false)).toBe('"X-TENANT" is listed twice.');
    expect(headerProblem([{ key: 'n', name: 'Authorization', example: '', required: true }], true)).toBe('Needs sign-in already adds the Authorization header.');
    expect(headerProblem([{ key: 'n', name: ' ', example: '', required: true }], false)).toBe('Every header needs a name.');
    expect(headerProblem([{ key: 'n', name: 'a b', example: '', required: true }], false)).toBe('"a b" is not a header name.');
    expect(parseExample('')).toBeUndefined();
    expect(parseExample('{"a":1}')).toEqual({ value: { a: 1 } });
    expect(parseExample('{a')).toEqual({ error: 'not valid JSON' });
  });

  it('AC-D1-24: writes the draft back, keeping the rest of the endpoint and dropping an empty request', () => {
    const saved = withDraft(fixed, {
      signIn: true,
      headers: [{ key: 'k', name: ' X-Trace ', example: '', required: true }],
      example: { quantity: 3 },
    });
    expect(saved).toMatchObject({ id: 'post.cart', status: 201, auth: 'bearer' });
    expect(saved.type === 'static' ? saved.request : null).toEqual({
      params: { type: 'object', properties: { cartId: { type: 'integer', minimum: 1 } } },
      query: { type: 'object', properties: { currency: { type: 'string', example: 'EGP' } }, required: ['currency'] },
      body: { type: 'object' },
      headers: [{ name: 'X-Trace', required: true }],
      example: { quantity: 3 },
    });
    const bare: EndpointDef = { id: 'g', type: 'static', method: 'GET', path: '/g', request: { headers: [{ name: 'a' }] } };
    expect(withDraft(bare, { signIn: false, headers: [], example: undefined })).toEqual({ id: 'g', type: 'static', method: 'GET', path: '/g' });
    const crud: EndpointDef = { id: 'c', type: 'crud', method: 'GET', path: '/c', collection: 'c', action: 'list', auth: 'bearer' };
    expect(withDraft(crud, { signIn: false, headers: [], example: undefined })).toEqual({ ...crud, auth: 'none' });
  });
});
