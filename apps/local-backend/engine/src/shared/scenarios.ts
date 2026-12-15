import type { Scenario } from '../schema.ts';

/** Available on every endpoint. An endpoint's own `scenarios` of the same name win. */
export const BUILTIN_SCENARIOS: Readonly<Record<string, Scenario>> = {
  notFound: { status: 404 },
  unauthorized: { status: 401 },
  forbidden: { status: 403 },
  rateLimited: { status: 429 },
  serverError: { status: 500 },
  unavailable: { status: 503 },
  slow: { delayMs: 3000 },
};

/**
 * How the scenario of a request was chosen: the `x-tempo-scenario` header, an earlier scenario's `then` hand-over, the
 * scenario forced with the admin API, the endpoint's `rotation` (sequential or random), the scenario's `when` conditions, or `normal` when no scenario applied and the
 * endpoint answered as usual. A hand-over to the normal response is `then` too.
 */
export type MatchedBy = 'header' | 'then' | 'forced' | 'rotation' | 'when' | 'normal';

/** Header that picks a scenario for one request. It wins over the scenario set with the admin API. */
export const SCENARIO_HEADER = 'x-tempo-scenario';
