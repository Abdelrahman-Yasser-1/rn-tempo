import { Router } from 'express';
import { afterAll, beforeAll, expect, it } from 'vitest';

import { startApi, type TestApi } from '../test/api.ts';

let api: TestApi;

beforeAll(async () => {
  api = await startApi({ PORTAL_ORIGIN: 'https://portal.example.com' });
  const broken = Router();
  broken.get('/broken', () => {
    throw new Error('secret detail about someone@example.com');
  });
  // Before the 404 handler, which is the last but one.
  api.app.use(broken);
  const { stack } = api.app.router;
  const added = stack.pop();
  if (added) {
    stack.splice(-2, 0, added);
  }
});

afterAll(() => api.stop());

it('answers on the health route', async () => {
  const reply = await api.request.get('/api/v1/health');
  expect(reply.status).toBe(200);
  expect(reply.body).toEqual({ status: 'ok' });
});

it('answers an unknown path with a 404 problem', async () => {
  const reply = await api.request.get('/api/v1/nothing-here');
  expect(reply.status).toBe(404);
  expect(reply.type).toBe('application/problem+json');
  expect(reply.body).toEqual({ type: 'about:blank', title: 'Not found', status: 404 });
});

it('answers broken JSON with 400', async () => {
  const reply = await api.request
    .post('/api/v1/health')
    .set('Content-Type', 'application/json')
    .send('{"a":');
  expect(reply.status).toBe(400);
  expect(reply.body).toMatchObject({ title: 'The request cannot be read' });
});

it('answers a body over the limit with 413', async () => {
  const reply = await api.request.post('/api/v1/health').send({ text: 'x'.repeat(200_000) });
  expect(reply.status).toBe(413);
  expect(reply.type).toBe('application/problem+json');
});

it('hides an unexpected error from the client', async () => {
  const reply = await api.request.get('/broken');
  expect(reply.status).toBe(500);
  expect(reply.body).toEqual({ type: 'about:blank', title: 'Something went wrong', status: 500 });
});

it('lets only the portal call it from a browser', async () => {
  const portal = await api.request
    .get('/api/v1/health')
    .set('Origin', 'https://portal.example.com');
  expect(portal.get('access-control-allow-origin')).toBe('https://portal.example.com');
  const other = await api.request.get('/api/v1/health').set('Origin', 'https://evil.example.com');
  expect(other.get('access-control-allow-origin')).not.toBe('https://evil.example.com');
});

it('returns the request id of the app, or its own', async () => {
  const id = 'b3b8a0de-0000-4000-8000-000000000000';
  const given = await api.request.get('/api/v1/health').set('x-request-id', id);
  expect(given.get('x-request-id')).toBe(id);
  const wrong = await api.request.get('/api/v1/health').set('x-request-id', 'a b');
  expect(wrong.get('x-request-id')).toMatch(/^[\da-f-]{36}$/);
});

it('logs the whole route pattern, also when the request fails', async () => {
  api.log.length = 0;
  await api.request.get('/api/v1/products/999999');
  expect(JSON.parse(api.log[0] ?? '{}')).toMatchObject({
    method: 'GET',
    route: '/api/v1/products/:id',
    status: 404,
  });
});

it('AC-B-8: keeps passwords, tokens and addresses out of the log', async () => {
  api.log.length = 0;
  await api.request
    .post('/api/v1/nothing-here?email=query@example.com')
    .set('Authorization', 'Bearer header-token')
    .send({ password: 'body-password', phone: '+201001234567' });
  await api.request.get('/api/v1/path@example.com');
  await api.request.get('/broken');
  const log = api.log.join('');
  expect(log).toContain('"status":404');
  expect(log).toContain('request failed');
  for (const secret of ['example.com', 'header-token', 'body-password', '201001234567']) {
    expect(log).not.toContain(secret);
  }
});
