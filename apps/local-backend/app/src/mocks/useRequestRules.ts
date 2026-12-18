import type { EndpointRequestRules } from '../api/admin-api.gen';
import type { EndpointDef, JsonSchema } from '../api/types';
import { useAdminQuery } from '../hooks/lb';

const isSchema = (value: unknown): value is JsonSchema => typeof value === 'object' && value !== null && !Array.isArray(value);

/**
 * The body rules of a built-in route (M8): login, refresh, register, the users add and update routes and GraphQL have a
 * body the engine checks but `backend.json` does not list. `GET /endpoints/:id/request` publishes the schema and a working
 * example. A static route lists its own rules and a CRUD route reads its table, so neither asks.
 */
export function useRequestRules(backend: string, endpoint: EndpointDef): { schema: JsonSchema | undefined; example: unknown; required: boolean } | null {
  const asks = endpoint.type !== 'static' && endpoint.type !== 'crud';
  const rules = useAdminQuery<EndpointRequestRules>(backend, `/endpoints/${encodeURIComponent(endpoint.id)}/request`, { enabled: asks });
  const data = rules.data;
  if (!asks || data === undefined || data.source !== 'builtin') return null;
  return { schema: isSchema(data.body) ? data.body : undefined, example: data.example, required: data.bodyRequired === true };
}
