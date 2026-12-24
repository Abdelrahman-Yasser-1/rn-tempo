import express, { Router } from 'express';
import supertest from 'supertest';
import { expect, it } from 'vitest';

import { versionedRouter } from './versions.ts';

function version(name: string) {
  const router = Router();
  router.get('/name', (_request, response) => {
    response.json(name);
  });
  return router;
}

const request = supertest(
  express().use(
    versionedRouter({
      v1: {
        router: version('one'),
        deprecated: {
          since: new Date('2027-01-01T00:00:00Z'),
          sunset: new Date('2027-07-01T00:00:00Z'),
        },
      },
      v2: { router: version('two') },
    }),
  ),
);

it('AC-B-4: tells clients of a deprecated version when it ends', async () => {
  const reply = await request.get('/v1/name');
  expect(reply.body).toBe('one');
  expect(reply.get('Deprecation')).toBe('@1798761600');
  expect(reply.get('Sunset')).toBe('Thu, 01 Jul 2027 00:00:00 GMT');
});

it('AC-B-4: says nothing on a current version', async () => {
  const reply = await request.get('/v2/name');
  expect(reply.body).toBe('two');
  expect(reply.headers).not.toHaveProperty('deprecation');
  expect(reply.headers).not.toHaveProperty('sunset');
});

it('AC-B-4: answers an unknown version with 404', async () => {
  expect((await request.get('/v9/name')).status).toBe(404);
});
