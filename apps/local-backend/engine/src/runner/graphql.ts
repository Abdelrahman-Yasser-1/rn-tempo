import { buildClientSchema, getIntrospectionQuery, printSchema, type GraphQLObjectType, type IntrospectionQuery } from 'graphql';

import type { RunnerGraphqlSchema, RunnerRequest, RunnerResponse } from '../shared/admin-api.ts';

/**
 * GraphQL requests of the runner (T17.E7). A `graphql` body is a query, its variables as JSON text and an optional
 * operation name. It is sent the way GraphQL over HTTP asks: a GET puts them in the URL's query string, any other method
 * sends `{ "query", "variables", "operationName" }` as a JSON body.
 */

/** An answer that is not a GraphQL schema, with the reason for a person. */
export class GraphqlSchemaUnreadable extends Error {}

export type GraphqlAsHttp = { ok: true; request: RunnerRequest } | { ok: false; problem: string };

/**
 * The request with its `graphql` body turned into what goes on the wire (other requests come back as they are).
 * `strict` (when sending) needs the variables to be a JSON object; otherwise (for the Code sheet, where `{{variables}}`
 * may still stand in them) their text is put into the JSON body as written.
 */
export function graphqlAsHttp(request: RunnerRequest, strict: boolean): GraphqlAsHttp {
  const body = request.body;
  if (body?.kind !== 'graphql') return { ok: true, request };
  const variablesText = body.variables?.trim() ?? '';
  let variables: Record<string, unknown> | undefined;
  if (strict && variablesText !== '') {
    let value: unknown;
    try {
      value = JSON.parse(variablesText) as unknown;
    } catch (error) {
      return { ok: false, problem: `The GraphQL variables are not JSON: ${error instanceof Error ? error.message : 'they cannot be read'}.` };
    }
    if (typeof value !== 'object' || value === null || Array.isArray(value)) return { ok: false, problem: 'The GraphQL variables are a JSON object, such as { "id": 1 }.' };
    variables = value as Record<string, unknown>;
  }
  const operationName = body.operationName === undefined || body.operationName === '' ? undefined : body.operationName;
  const { body: _graphql, ...rest } = request;
  if (request.method === 'GET') {
    const params = new URLSearchParams({ query: body.query });
    if (variablesText !== '') params.set('variables', variables === undefined ? variablesText : JSON.stringify(variables));
    if (operationName !== undefined) params.set('operationName', operationName);
    const hash = rest.url.indexOf('#');
    const [base, fragment] = hash === -1 ? [rest.url, ''] : [rest.url.slice(0, hash), rest.url.slice(hash)];
    const joiner = !base.includes('?') ? '?' : base.endsWith('?') || base.endsWith('&') ? '' : '&';
    return { ok: true, request: { ...rest, url: `${base}${joiner}${params.toString()}${fragment}` } };
  }
  let text: string;
  if (strict) {
    text = JSON.stringify({ query: body.query, ...(variables === undefined ? {} : { variables }), ...(operationName === undefined ? {} : { operationName }) });
  } else {
    const parts = [`"query": ${JSON.stringify(body.query)}`];
    if (variablesText !== '') parts.push(`"variables": ${variablesText}`);
    if (operationName !== undefined) parts.push(`"operationName": ${JSON.stringify(operationName)}`);
    text = `{ ${parts.join(', ')} }`;
  }
  // Without a Content-Type a JSON body would go out as text in the Code sheet's snippets, and GraphQL servers refuse that.
  const typed = rest.headers.some((header) => header.name.toLowerCase() === 'content-type');
  return { ok: true, request: { ...rest, headers: typed ? rest.headers : [...rest.headers, { name: 'Content-Type', value: 'application/json' }], body: { kind: 'json', text } } };
}

/** The request that asks a GraphQL server for its schema: the standard introspection query, POSTed to the request's URL with its headers. */
export function introspectionRequest(request: RunnerRequest): RunnerRequest {
  return { method: 'POST', url: request.url, headers: request.headers, body: { kind: 'graphql', query: getIntrospectionQuery({ descriptions: true }), operationName: 'IntrospectionQuery' } };
}

/** A GraphQL server's answer to the introspection query, read into its schema as SDL and the fields of its root types. Throws a reason for a person. */
export function schemaFromResponse(response: RunnerResponse): RunnerGraphqlSchema {
  if (response.truncated) throw new GraphqlSchemaUnreadable('The schema is larger than the runner reads.');
  if (response.encoding !== 'utf8') throw new GraphqlSchemaUnreadable(`The server answered ${String(response.status)} with a body that is not text.`);
  let payload: unknown;
  try {
    payload = JSON.parse(response.body) as unknown;
  } catch {
    throw new GraphqlSchemaUnreadable(`The server answered ${String(response.status)} with a body that is not JSON, so it is not a GraphQL endpoint or the URL is wrong.`);
  }
  const answer = typeof payload === 'object' && payload !== null ? (payload as { data?: unknown; errors?: unknown }) : {};
  const data = typeof answer.data === 'object' && answer.data !== null ? (answer.data as Partial<IntrospectionQuery>) : undefined;
  if (data?.__schema === undefined || data.__schema === null) {
    const first = Array.isArray(answer.errors) ? (answer.errors[0] as { message?: unknown } | undefined) : undefined;
    if (typeof first?.message === 'string') throw new GraphqlSchemaUnreadable(`The server refused the schema query: ${first.message}`);
    throw new GraphqlSchemaUnreadable(`The server answered ${String(response.status)} without a schema (introspection may be switched off).`);
  }
  let schema: ReturnType<typeof buildClientSchema>;
  try {
    schema = buildClientSchema(data as IntrospectionQuery);
  } catch (error) {
    throw new GraphqlSchemaUnreadable(`The server's schema cannot be read: ${error instanceof Error ? error.message : 'it is not valid'}.`);
  }
  const fields = (type: GraphQLObjectType | null | undefined): string[] => (type === null || type === undefined ? [] : Object.keys(type.getFields()).sort());
  const query = schema.getQueryType();
  const mutation = schema.getMutationType();
  const subscription = schema.getSubscriptionType();
  return {
    sdl: printSchema(schema),
    ...(query ? { queryType: query.name } : {}),
    ...(mutation ? { mutationType: mutation.name } : {}),
    ...(subscription ? { subscriptionType: subscription.name } : {}),
    operations: { query: fields(query), mutation: fields(mutation), subscription: fields(subscription) },
    typeCount: Object.keys(schema.getTypeMap()).filter((name) => !name.startsWith('__')).length,
  };
}
