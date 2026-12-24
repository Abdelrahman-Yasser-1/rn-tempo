import { z } from 'zod';
import {
  createDocument,
  type ZodOpenApiOperationObject,
  type ZodOpenApiPathsObject,
} from 'zod-openapi';

import { endpoints } from './contract/index.ts';
import type { Endpoint } from './shared/endpoint.ts';

const ProblemSchema = z
  .object({
    type: z.string(),
    title: z.string(),
    status: z.int(),
    detail: z.string().optional(),
    errors: z.array(z.object({ path: z.string(), message: z.string() })).optional(),
  })
  .meta({ id: 'Problem' });

const problem = (description: string) => ({
  description,
  content: { 'application/problem+json': { schema: ProblemSchema } },
});

function describe(endpoint: Endpoint): ZodOpenApiOperationObject {
  const hasInput = endpoint.params ?? endpoint.query ?? endpoint.body;
  const problems = {
    ...(hasInput ? { 400: 'The request is not valid' } : {}),
    ...(endpoint.access === 'user' ? { 401: 'Sign in first' } : {}),
    ...endpoint.problems,
  };
  return {
    operationId: endpoint.id,
    summary: endpoint.summary,
    tags: [endpoint.tag],
    security: endpoint.access === 'user' ? [{ accessToken: [] }] : [],
    requestParams: {
      ...(endpoint.params instanceof z.ZodObject ? { path: endpoint.params } : {}),
      ...(endpoint.query instanceof z.ZodObject ? { query: endpoint.query } : {}),
    },
    ...(endpoint.body
      ? { requestBody: { content: { 'application/json': { schema: endpoint.body } } } }
      : {}),
    responses: {
      [`${endpoint.status}`]: {
        description: 'Success',
        content: { 'application/json': { schema: endpoint.response } },
      },
      ...Object.fromEntries(Object.entries(problems).map(([code, text]) => [code, problem(text)])),
    },
  };
}

/** The OpenAPI 3.1 document of version 1. Postman, Bruno and Mockrain import it. */
export function createOpenApi() {
  const paths: ZodOpenApiPathsObject = {};
  for (const endpoint of endpoints) {
    const path = endpoint.path.replace(/:(\w+)/g, '{$1}');
    paths[path] = { ...paths[path], [endpoint.method]: describe(endpoint) };
  }
  return createDocument({
    openapi: '3.1.0',
    info: { title: 'API', version: '1.0.0' },
    servers: [{ url: '/api/v1' }],
    paths,
    components: {
      securitySchemes: { accessToken: { type: 'http', scheme: 'bearer', bearerFormat: 'JWT' } },
    },
  });
}
