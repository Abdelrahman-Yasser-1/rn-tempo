import type { PresetFile } from './presets.ts';

const json = (value: unknown): string => `${JSON.stringify(value, null, 2)}\n`;
const URL_BASE = '{{baseUrl}}/api/v1';
const JSON_HEADER = { name: 'Content-Type', value: 'application/json' };

/** The saved requests (a collection with checks, run in name order) and the two environments. */
export function demoRunnerFiles(): PresetFile[] {
  const request = (file: string, value: unknown): PresetFile => ({ path: `requests/Shop API/${file}.json`, text: json(value) });
  return [
    request('1 Sign in', {
      method: 'POST',
      url: `${URL_BASE}/auth/login`,
      headers: [JSON_HEADER],
      body: { kind: 'json', text: json({ username: 'sam', password: 'sampass' }).trimEnd() },
      checks: [
        { source: 'status', op: 'equals', value: '200' },
        { source: 'json', path: 'accessToken', op: 'exists' },
      ],
      extract: [{ variable: 'token', source: 'json', path: 'accessToken' }],
    }),
    request('2 List products', {
      method: 'GET',
      url: `${URL_BASE}/products?limit=10`,
      headers: [],
      checks: [
        { source: 'status', op: 'equals', value: '200' },
        { source: 'json', path: 'products.length', op: 'greaterThan', value: '0' },
        { source: 'time', op: 'lessThan', value: '1000' },
      ],
    }),
    request('3 Empty list scenario', {
      method: 'GET',
      url: `${URL_BASE}/products`,
      headers: [{ name: 'x-tempo-scenario', value: 'empty' }],
      checks: [{ source: 'json', path: 'total', op: 'equals', value: '0' }],
    }),
    request('4 Quote a cart', {
      method: 'POST',
      url: `${URL_BASE}/cart/quote`,
      headers: [JSON_HEADER],
      body: { kind: 'json', text: json({ items: [{ productId: 1, quantity: 2 }] }).trimEnd() },
      checks: [
        { source: 'status', op: 'equals', value: '200' },
        { source: 'json', path: 'total', op: 'equals', value: '35' },
      ],
    }),
    request('5 Place an order', {
      method: 'POST',
      url: `${URL_BASE}/orders`,
      headers: [JSON_HEADER, { name: 'Authorization', value: 'Bearer {{token}}' }],
      body: { kind: 'json', text: json({ productId: 1, quantity: 2 }).trimEnd() },
      checks: [{ source: 'status', op: 'equals', value: '201' }],
    }),
    { path: 'environments/Staging.json', text: json({ variables: [{ name: 'baseUrl', value: 'https://staging.shop.example' }, { name: 'apiKey', secret: true }] }) },
    { path: 'environments/Production.json', text: json({ variables: [{ name: 'baseUrl', value: 'https://api.shop.example' }, { name: 'apiKey', secret: true }] }) },
  ];
}
