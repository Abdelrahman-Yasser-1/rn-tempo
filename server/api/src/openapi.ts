import { z } from 'zod';
import {
  createDocument,
  type ZodOpenApiOperationObject,
  type ZodOpenApiPathsObject,
} from 'zod-openapi';

import { adminEndpoints } from './contract/admin/index.ts';
import { endpoints } from './contract/index.ts';
import type { Access, Endpoint } from './contract/endpoint.ts';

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

/** What a client must send, and the problems that follow when it does not. */
function security(access: Access): { schemes: Record<string, []>[]; problems: object } {
  if (access === 'public') {
    return { schemes: [], problems: {} };
  }
  if (access === 'user') {
    return { schemes: [{ accessToken: [] }], problems: { 401: 'Sign in first' } };
  }
  const wrongSite = 'It was not sent by the portal';
  if (access === 'portal') {
    return { schemes: [], problems: { 403: wrongSite } };
  }
  const denied = access === 'admin' ? wrongSite : `The role has no \`${access.permission}\``;
  return {
    schemes: [{ portalSession: [] }],
    problems: { 401: 'Sign in first', 403: denied },
  };
}

function describe(endpoint: Endpoint): ZodOpenApiOperationObject {
  const hasInput = endpoint.params ?? endpoint.query ?? endpoint.body;
  const { schemes, problems: accessProblems } = security(endpoint.access);
  const problems: Record<string, string> = {
    ...(hasInput ? { 400: 'The request is not valid' } : {}),
    ...accessProblems,
    ...endpoint.problems,
  };
  return {
    operationId: endpoint.id,
    summary: endpoint.summary,
    tags: [endpoint.tag],
    security: schemes,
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
  for (const endpoint of [...endpoints, ...adminEndpoints]) {
    const path = endpoint.path.replace(/:(\w+)/g, '{$1}');
    paths[path] = { ...paths[path], [endpoint.method]: describe(endpoint) };
  }
  return createDocument({
    openapi: '3.1.0',
    info: { title: 'API', version: '1.0.0' },
    servers: [{ url: '/api/v1' }],
    paths,
    components: {
      securitySchemes: {
        accessToken: { type: 'http', scheme: 'bearer', bearerFormat: 'JWT' },
        portalSession: {
          type: 'apiKey',
          in: 'cookie',
          name: '__Host-portal_session',
          description: 'Set by `POST /admin/session`. In dev its name has no `__Host-`',
        },
      },
    },
  });
}
