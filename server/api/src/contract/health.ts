import { z } from 'zod';

import { defineEndpoint } from '../shared/endpoint.ts';

export const getHealth = defineEndpoint({
  id: 'health.get',
  method: 'get',
  path: '/health',
  summary: 'Whether the API can answer requests',
  tag: 'health',
  access: 'public',
  status: 200,
  response: z.object({ status: z.literal('ok') }),
  problems: { 503: 'The database cannot be reached' },
});
