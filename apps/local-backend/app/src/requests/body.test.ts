import { describe, expect, it } from 'vitest';

import type { RunnerRequest } from '../api/admin-api.gen';

import {
  decodeForm,
  encodeForm,
  fieldsOf,
  formRows,
  jsonProblem,
  modeOf,
  pairsOf,
  switchMode,
  variablesProblem,
} from './body';

const base: RunnerRequest = {
  method: 'POST',
  url: '{{baseUrl}}/checkout',
  headers: [{ name: 'Accept', value: 'application/json' }],
};
const json = (text: string): RunnerRequest => ({ ...base, body: { kind: 'json', text } });
const urlencoded = (text: string): RunnerRequest => ({
  ...base,
  headers: [...base.headers, { name: 'Content-Type', value: 'application/x-www-form-urlencoded' }],
  body: { kind: 'text', text },
});

describe('body modes', () => {
  it('reads the mode from the body kind and the Content-Type header', () => {
    expect(modeOf(base)).toBe('none');
    expect(modeOf(json('{}'))).toBe('json');
    expect(modeOf(urlencoded('a=1'))).toBe('urlencoded');
    expect(modeOf({ ...base, body: { kind: 'text', text: '<a/>' } })).toBe('raw');
    expect(modeOf({ ...base, body: { kind: 'form', fields: [] } })).toBe('multipart');
    expect(modeOf({ ...base, body: { kind: 'graphql', query: '{ a }' } })).toBe('graphql');
    expect(modeOf({ ...base, body: { kind: 'file', file: 'fixtures/lamp.png' } })).toBe('binary');
  });

  it('starts a binary body with no file and no Content-Type, and keeps no pairs from it', () => {
    expect(switchMode(urlencoded('a=1'), 'binary')).toEqual({
      ...base,
      body: { kind: 'file', file: '' },
    });
    const binary: RunnerRequest = { ...base, body: { kind: 'file', file: 'a.png' } };
    expect(pairsOf(binary)).toEqual([]);
    expect(switchMode(binary, 'json').body).toEqual({ kind: 'json', text: '' });
  });

  it('moves the pairs of a flat JSON object to a URL-encoded body and back, keeping value types', () => {
    const encoded = switchMode(
      json('{"cart_id": "cart 9", "qty": 2, "coupon": {{coupon}}}'),
      'urlencoded',
    );
    expect(encoded.headers).toEqual([
      { name: 'Accept', value: 'application/json' },
      { name: 'Content-Type', value: 'application/x-www-form-urlencoded' },
    ]);
    expect(encoded.body).toEqual({ kind: 'text', text: 'cart_id=cart+9&qty=2&coupon={{coupon}}' });
    const back = switchMode(urlencoded('cart_id=cart+9&qty=2'), 'json');
    expect(back.headers).toEqual([{ name: 'Accept', value: 'application/json' }]);
    expect(back.body).toEqual({ kind: 'json', text: '{\n  "cart_id": "cart 9",\n  "qty": 2\n}' });
  });

  it('keeps the rows when moving between URL-encoded and multipart', () => {
    const multipart = switchMode(urlencoded('a=1&b=two'), 'multipart');
    expect(multipart.headers).toEqual(base.headers);
    expect(multipart.body).toEqual({
      kind: 'form',
      fields: [
        { name: 'a', value: '1' },
        { name: 'b', value: 'two' },
      ],
    });
    expect(switchMode(multipart, 'urlencoded').body).toEqual({ kind: 'text', text: 'a=1&b=two' });
  });

  it('turns pairs into GraphQL variables and Raw into text/plain unless it names its type', () => {
    expect(switchMode(urlencoded('id=7'), 'graphql').body).toEqual({
      kind: 'graphql',
      query: '',
      variables: '{\n  "id": 7\n}',
    });
    const raw = switchMode(json('{"a":1}'), 'raw');
    expect(raw.body).toEqual({ kind: 'text', text: '{"a":1}' });
    expect(raw.headers.at(-1)).toEqual({ name: 'Content-Type', value: 'text/plain' });
    const xml = switchMode(
      {
        ...base,
        headers: [{ name: 'content-type', value: 'application/xml' }],
        body: { kind: 'json', text: '' },
      },
      'raw',
    );
    expect(xml.headers).toEqual([{ name: 'Content-Type', value: 'application/xml' }]);
  });

  it('drops the body and its URL-encoded Content-Type for None', () => {
    expect(switchMode(urlencoded('a=1'), 'none')).toEqual(base);
  });

  it('lists no pairs for text that is not an object', () => {
    expect(pairsOf(json('[1, 2]'))).toEqual([]);
    expect(pairsOf(json('{broken'))).toEqual([]);
  });
});

describe('URL-encoded text', () => {
  it('percent-encodes names and values but leaves {{variables}} as written', () => {
    expect(
      encodeForm([
        { name: 'q', value: 'a&b=c d' },
        { name: 'token', value: '{{token}}' },
        { name: 'empty', value: '' },
      ]),
    ).toBe('q=a%26b%3Dc+d&token={{token}}&empty=');
  });

  it('decodes pairs in order, keeping repeated names and text it cannot decode', () => {
    expect(decodeForm('a=1&a=2&b&bad=%E0')).toEqual([
      { name: 'a', value: '1' },
      { name: 'a', value: '2' },
      { name: 'b', value: '' },
      { name: 'bad', value: '%E0' },
    ]);
  });

  it('keeps a file field as a file through the table', () => {
    const rows = formRows([
      { name: 'note', value: 'hi' },
      { name: 'receipt', file: 'files/receipt.png' },
    ]);
    expect(rows[1]?.description).toBe('file');
    expect(fieldsOf(rows)).toEqual([
      { name: 'note', value: 'hi' },
      { name: 'receipt', file: 'files/receipt.png' },
    ]);
  });
});

describe('JSON problems', () => {
  it('accepts bare {{variables}} and empty text', () => {
    expect(jsonProblem('{"coupon": {{coupon}}, "name": "{{name}}"}')).toBeNull();
    expect(jsonProblem('   ')).toBeNull();
  });

  it('says what is wrong and where, counting lines from 1', () => {
    const problem = jsonProblem('{\n  "a": 1\n  "b": 2\n}');
    expect(problem).not.toBeNull();
    expect(problem?.line).toBe(3);
    expect(problem?.column).toBe(3);
    expect(problem?.message).not.toMatch(/position|line \d/);
  });

  it('wants GraphQL variables to be an object', () => {
    expect(variablesProblem('')).toBeNull();
    expect(variablesProblem('{"id": {{id}}}')).toBeNull();
    expect(variablesProblem('[1]')).toBe('Variables must be a JSON object, like {"id": 1}.');
    expect(variablesProblem('{"id": }')).toMatch(/line 1, column \d+\.$/);
  });
});
