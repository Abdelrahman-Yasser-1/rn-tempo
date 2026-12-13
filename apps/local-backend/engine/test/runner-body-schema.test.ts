import { describe, expect, it } from 'vitest';

import { bodySchemaOf } from '../src/runner/body-schema.ts';
import { BackendSchema } from '../src/schema.ts';

const definition = BackendSchema.parse({
  name: 'shop',
  basePath: '/api',
  collections: [{ name: 'todos', fields: [{ name: 'title', type: 'string', required: true }, { name: 'done', type: 'boolean' }] }],
  endpoints: [
    { id: 'todos.create', type: 'crud', collection: 'todos', action: 'create', method: 'POST', path: '/todos' },
    { id: 'todos.update', type: 'crud', collection: 'todos', action: 'update', method: 'PUT', path: '/todos/:id' },
    { id: 'todos.list', type: 'crud', collection: 'todos', action: 'list', method: 'GET', path: '/todos' },
    { id: 'post.login', type: 'auth', action: 'login', method: 'POST', path: '/auth/login' },
    { id: 'echo', type: 'static', method: 'POST', path: '/echo/:x', request: { body: { type: 'object', properties: { a: { type: 'string' } } }, example: { a: 'hi' } } },
  ],
});
const base = 'http://127.0.0.1:3000';
const todos = { type: 'object', additionalProperties: false, properties: { done: { type: 'boolean' }, title: { type: 'string' } }, required: ['title'] };

describe('the body an endpoint expects', () => {
  it('finds the endpoint a request reaches and its schema, references put in place', () => {
    expect(bodySchemaOf(definition, { method: 'POST', url: `${base}/api/todos` }, base)).toEqual({ endpoint: 'POST /api/todos', required: true, schema: todos });
    expect(bodySchemaOf(definition, { method: 'put', url: 'http://localhost:3000/api/todos/7?x=1' }, base)).toEqual({ endpoint: 'PUT /api/todos/{id}', required: true, schema: todos });
    expect(bodySchemaOf(definition, { method: 'POST', url: `${base}/api/echo/z` }, base)).toEqual({
      endpoint: 'POST /api/echo/{x}',
      required: false,
      schema: { type: 'object', properties: { a: { type: 'string' } } },
      example: { a: 'hi' },
    });
    const login = bodySchemaOf(definition, { method: 'POST', url: `${base}/api/auth/login/` }, base);
    expect(login.endpoint).toBe('POST /api/auth/login');
    expect((login.schema as { required: string[] }).required).toEqual(['username', 'password']);
  });

  it('gives the endpoint alone when it takes no body', () => {
    expect(bodySchemaOf(definition, { method: 'GET', url: `${base}/api/todos` }, base)).toEqual({ endpoint: 'GET /api/todos' });
  });

  it('gives nothing for another server, another path or a URL that is not one', () => {
    expect(bodySchemaOf(definition, { method: 'POST', url: 'http://127.0.0.1:4000/api/todos' }, base)).toEqual({});
    expect(bodySchemaOf(definition, { method: 'POST', url: `${base}/todos` }, base)).toEqual({});
    expect(bodySchemaOf(definition, { method: 'DELETE', url: `${base}/api/todos` }, base)).toEqual({});
    expect(bodySchemaOf(definition, { method: 'POST', url: `${base}/api/todos/1/2` }, base)).toEqual({});
    expect(bodySchemaOf(definition, { method: 'POST', url: 'not a url' }, base)).toEqual({});
  });

  it('reads a team server\'s address with its prefix', () => {
    const team = 'https://mock.example/b/shop';
    expect(bodySchemaOf(definition, { method: 'POST', url: `${team}/api/todos` }, team).endpoint).toBe('POST /b/shop/api/todos');
    expect(bodySchemaOf(definition, { method: 'POST', url: 'https://mock.example/api/todos' }, team)).toEqual({});
  });
});
