import { describe, expect, it } from 'vitest';

import { splitCurlCommands } from '../src/import/curl-import.ts';
import { importAnyText } from '../src/import/detect.ts';

import { fixture } from './import-helpers.ts';

describe('T17.H5 importing cURL commands', () => {
  it('splits text into commands, keeping continued lines together and dropping # comments', () => {
    const commands = splitCurlCommands(fixture('collections/commands.curl.txt'));
    expect(commands).toHaveLength(5);
    expect(commands[1]).toContain("--data-raw '{\"productId\": 1}'");
  });

  it('makes an endpoint per command with its method, path parameters, query and bearer sign-in', () => {
    const api = importAnyText(fixture('collections/commands.curl.txt'), 'commands.txt');
    expect(api.format).toBe('curl');
    expect(api.endpoints.map((endpoint) => `${endpoint.method} ${endpoint.path}`)).toEqual(['GET /api/products', 'POST /api/orders', 'PUT /api/orders/:orderId']);
    expect(api.endpoints[0]?.request).toEqual({ query: { type: 'object', properties: { category: { type: 'string' } } } });
    expect(api.endpoints[1]).toMatchObject({ auth: 'bearer', status: 200, body: {} });
    expect(api.warnings).toEqual(expect.arrayContaining(['Command 5 was skipped: The command has no URL.', expect.stringContaining('method HEAD was skipped'), expect.stringContaining('3 endpoints have no saved response')]));
  });

  it('reads one command pasted on its own', () => {
    const api = importAnyText("curl 'https://api.example.com/v1/me' -H 'accept: application/json'", 'pasted text');
    expect(api.endpoints.map((endpoint) => endpoint.id)).toEqual(['get.v1.me']);
  });

  it('names every kind it reads when the text is none of them', () => {
    expect(() => importAnyText('{"hello": "world"}', 'x.json')).toThrow(/Postman collection.*Mockoon environment.*HAR file or cURL commands/);
  });
});
