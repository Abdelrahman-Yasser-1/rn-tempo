import { afterEach, describe, expect, it } from 'vitest';

import { runnerAuditBody } from '../src/admin-runner.ts';
import { generateCode } from '../src/runner/codegen.ts';
import { graphqlAsHttp, schemaFromResponse } from '../src/runner/graphql.ts';
import { parseRunnerRequest } from '../src/runner/request.ts';
import type { BackendInput } from '../src/schema.ts';
import type { RunnerRequest, RunnerResponse } from '../src/shared/admin-api.ts';

import { serve, stopAll } from './helpers.ts';
import { endpoints } from './realtime-helpers.ts';

afterEach(async () => {
  await stopAll();
});

const graph = (introspection = true): BackendInput => ({
  name: 'graph',
  collections: [
    {
      name: 'products',
      fields: [{ name: 'title', type: 'string', required: true }],
      seed: [{ title: 'Phone' }, { title: 'Lamp' }, { title: 'Desk' }],
    },
  ],
  endpoints: endpoints([{ id: 'post.graphql', type: 'graphql', method: 'POST', path: '/graphql', introspection }]),
});

type Call = (method: string, path: string, body?: unknown) => Promise<{ status: number; json: Record<string, unknown> & { detail?: string } }>;

async function admin(introspection = true): Promise<{ call: Call; url: string }> {
  const { backend, url } = await serve(graph(introspection));
  const call: Call = async (method, path, body) => {
    const response = await fetch(`http://127.0.0.1:${String(backend.admin.port)}/__admin${path}`, {
      method,
      headers: { authorization: `Bearer ${backend.admin.token}`, ...(body === undefined ? {} : { 'content-type': 'application/json' }) },
      ...(body === undefined ? {} : { body: JSON.stringify(body) }),
    });
    return { status: response.status, json: (await response.json()) as Record<string, unknown> };
  };
  return { call, url };
}

const QUERY = 'query List($limit: Int) { products(limit: $limit) { title } }';

const graphqlRequest = (overrides: Partial<RunnerRequest> = {}, body: Partial<Extract<RunnerRequest['body'], { kind: 'graphql' }>> = {}): RunnerRequest => ({
  method: 'POST',
  url: 'https://api.example.com/graphql',
  headers: [{ name: 'Authorization', value: 'Bearer {{token}}' }],
  body: { kind: 'graphql', query: QUERY, variables: '{ "limit": 2 }', operationName: 'List', ...body },
  ...overrides,
});

describe('graphql requests: what goes on the wire', () => {
  it('sends a POST as a JSON body and a GET in the query string', () => {
    expect(graphqlAsHttp(graphqlRequest(), true)).toEqual({
      ok: true,
      request: { method: 'POST', url: 'https://api.example.com/graphql', headers: [{ name: 'Authorization', value: 'Bearer {{token}}' }, { name: 'Content-Type', value: 'application/json' }], body: { kind: 'json', text: JSON.stringify({ query: QUERY, variables: { limit: 2 }, operationName: 'List' }) } },
    });
    const get = graphqlAsHttp(graphqlRequest({ method: 'GET', url: 'https://api.example.com/graphql?v=1#top' }), true);
    expect(get.ok && get.request.body).toBe(undefined);
    const url = new URL(get.ok ? get.request.url : '');
    expect(url.hash).toBe('#top');
    expect(url.searchParams.get('v')).toBe('1');
    expect(url.searchParams.get('query')).toBe(QUERY);
    expect(url.searchParams.get('variables')).toBe('{"limit":2}');
    expect(url.searchParams.get('operationName')).toBe('List');
  });

  it('leaves out empty variables and operation name, and other bodies alone', () => {
    const bare = graphqlAsHttp(graphqlRequest({}, { variables: '  ', operationName: '' }), true);
    expect(bare.ok && bare.request.body).toEqual({ kind: 'json', text: JSON.stringify({ query: QUERY }) });
    const json: RunnerRequest = { method: 'POST', url: 'x', headers: [], body: { kind: 'json', text: '{}' } };
    expect(graphqlAsHttp(json, true)).toEqual({ ok: true, request: json });
  });

  it('refuses variables that are not a JSON object when sending, and keeps their text for the Code sheet', () => {
    expect(graphqlAsHttp(graphqlRequest({}, { variables: '{ "limit": {{n}} }' }), true)).toMatchObject({ ok: false, problem: expect.stringMatching(/not JSON/) as unknown });
    expect(graphqlAsHttp(graphqlRequest({}, { variables: '[1]' }), true)).toMatchObject({ ok: false, problem: expect.stringMatching(/JSON object/) as unknown });
    const loose = graphqlAsHttp(graphqlRequest({}, { variables: '{ "limit": {{n}} }' }), false);
    expect(loose.ok && loose.request.body).toEqual({ kind: 'json', text: `{ "query": ${JSON.stringify(QUERY)}, "variables": { "limit": {{n}} }, "operationName": "List" }` });
  });

  it('writes code and cURL with the JSON body', () => {
    const curl = generateCode(graphqlRequest(), 'curl').code;
    expect(curl).toContain('--data-raw');
    expect(curl).toContain('"operationName": "List"');
    const fetchCode = generateCode(graphqlRequest(), 'fetch').code;
    expect(fetchCode).toContain('"limit": 2');
    expect(fetchCode).toContain('"Content-Type": "application/json"');
    const typed = graphqlAsHttp(graphqlRequest({ headers: [{ name: 'content-type', value: 'application/graphql-response+json' }] }), true);
    expect(typed.ok && typed.request.headers).toEqual([{ name: 'content-type', value: 'application/graphql-response+json' }]);
  });

  it('checks the body when a request is read', () => {
    expect(parseRunnerRequest(graphqlRequest()).ok).toBe(true);
    expect(parseRunnerRequest(graphqlRequest({}, { query: '' }))).toMatchObject({ ok: false, problems: [expect.stringMatching(/body\.query: A GraphQL request has a query/) as unknown] });
    expect(parseRunnerRequest(graphqlRequest({}, { operationName: '1st' }))).toMatchObject({ ok: false, problems: [expect.stringMatching(/body\.operationName/) as unknown] });
  });
});

describe('graphql requests: the schema an answer holds', () => {
  const answer = (body: string, overrides: Partial<RunnerResponse> = {}): RunnerResponse => ({ url: 'x', status: 200, statusText: 'OK', headers: [], encoding: 'utf8', body, size: body.length, truncated: false, timing: { totalMs: 1 }, redirects: [], via: 'network', ...overrides });

  it('explains an answer that is not a schema', () => {
    expect(() => schemaFromResponse(answer('<html></html>', { status: 404 }))).toThrow(/answered 404 with a body that is not JSON/);
    expect(() => schemaFromResponse(answer('{"errors":[{"message":"Introspection is off"}]}'))).toThrow(/refused the schema query: Introspection is off/);
    expect(() => schemaFromResponse(answer('{"data":{}}'))).toThrow(/without a schema/);
    expect(() => schemaFromResponse(answer('{}', { truncated: true }))).toThrow(/larger than the runner reads/);
    expect(() => schemaFromResponse(answer('AAE=', { encoding: 'base64' }))).toThrow(/not text/);
  });

  it('hides credentials in the audit', () => {
    const audited = runnerAuditBody('POST /runner/graphql-schema', { request: graphqlRequest(), variables: { token: 'abc' } }) as { request: RunnerRequest; variables: Record<string, string> };
    expect(audited.request.headers[0]?.value).toBe('[REDACTED]');
    expect(audited.variables.token).toBe('[REDACTED]');
  });
});

describe('graphql requests: sending and fetching a schema from a local engine', () => {
  it('sends a query with variables filled in', async () => {
    const { call, url } = await admin();
    const sent = await call('POST', '/runner/send', { request: graphqlRequest({ url: `${url}/graphql`, headers: [] }, { variables: '{ "limit": {{n}} }' }), variables: { n: '2' } });
    expect(sent.status).toBe(200);
    expect(JSON.parse(String(sent.json.body))).toEqual({ data: { products: [{ title: 'Phone' }, { title: 'Lamp' }] } });
    const bad = await call('POST', '/runner/send', { request: graphqlRequest({ url: `${url}/graphql`, headers: [] }, { variables: '{ limit: 2 }' }) });
    expect(bad.status).toBe(400);
    expect(bad.json.detail).toMatch(/GraphQL variables are not JSON/);
  });

  it('saves a GraphQL request as a file and writes it back the same', async () => {
    const { call } = await admin();
    const request = graphqlRequest({ url: '{{baseUrl}}/graphql', headers: [] });
    expect((await call('PUT', '/runner/request?path=Graph%2FList', { request })).status).toBe(201);
    expect((await call('GET', '/runner/request?path=Graph%2FList')).json).toMatchObject({ path: 'Graph/List', request });
    const run = await call('POST', '/runner/run', { collection: 'Graph', environment: 'Local' });
    expect(run.json).toMatchObject({ total: 1, passed: 1 });
  });

  it('fetches the schema as SDL with the fields of each root type', async () => {
    const { call, url } = await admin();
    const fetched = await call('POST', '/runner/graphql-schema', { request: { method: 'GET', url: `${url}/graphql`, headers: [] } });
    expect(fetched.status).toBe(200);
    expect(fetched.json.sdl).toMatch(/type Product \{/);
    expect(fetched.json).toMatchObject({ queryType: 'Query', mutationType: 'Mutation', subscriptionType: 'Subscription' });
    const operations = fetched.json.operations as { query: string[]; mutation: string[]; subscription: string[] };
    expect(operations.query).toContain('products');
    expect(operations.mutation).toContain('createProduct');
    expect(operations.subscription).toContain('productsCreated');
    expect(fetched.json.typeCount).toBeGreaterThan(5);
    const missing = await call('POST', '/runner/graphql-schema', { request: { method: 'POST', url: `${url}/nothing-here`, headers: [] } });
    expect(missing.status).toBe(422);
    expect((await call('POST', '/runner/graphql-schema', { request: { method: 'POST', url: '{{nope}}/graphql', headers: [] } })).json.detail).toMatch(/No value for \{\{nope\}\}/);
    expect((await call('POST', '/runner/graphql-schema', { request: { url: 'x' } })).status).toBe(400);
  });

  it('says so when introspection is switched off', async () => {
    const { call, url } = await admin(false);
    const fetched = await call('POST', '/runner/graphql-schema', { request: { method: 'POST', url: `${url}/graphql`, headers: [] } });
    expect(fetched.status).toBe(422);
    expect(fetched.json.detail).toMatch(/refused the schema query/);
  });
});
