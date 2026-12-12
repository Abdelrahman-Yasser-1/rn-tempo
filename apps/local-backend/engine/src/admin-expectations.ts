import type { AdminRoute } from './admin.ts';
import type { Engine } from './engine.ts';
import { parseExpectations } from './expectations.ts';
import { jsonReply, problemReply, readJson } from './http.ts';
import type { ExpectationReport } from './shared/admin-api.ts';
import { checkExpectations } from './shared/expectations.ts';

/**
 * Request checks (T17.H3): `POST /requests/check` answers expectations from the request log the engine keeps in memory (the
 * last 500 requests). It only reads, so any role that can read the log can run it. `after` limits the check to requests
 * after that log id, which is how a client checks only what happened since it started watching.
 */
export function adminExpectationRoutes(engine: Engine): AdminRoute[] {
  return [
    {
      method: 'POST',
      pattern: '/requests/check',
      handler: (ctx) => {
        const parsed = readJson(ctx);
        if (!parsed.ok) return parsed.reply;
        const input = typeof parsed.value === 'object' && parsed.value !== null && !Array.isArray(parsed.value) ? (parsed.value as Record<string, unknown>) : {};
        const extra = Object.keys(input).filter((key) => key !== 'expectations' && key !== 'after');
        if (extra.length > 0) return problemReply(400, { detail: `Unknown field ${extra.map((key) => `"${key}"`).join(', ')}. Send { "expectations": [...], "after"?: <request id> }.` });
        const after = input.after ?? 0;
        if (typeof after !== 'number' || !Number.isInteger(after) || after < 0) return problemReply(400, { detail: '"after" is a request id: a whole number, 0 or more.' });
        const expectations = parseExpectations(input.expectations);
        if (!expectations.ok) return problemReply(400, { detail: `Invalid expectations: ${expectations.problems.join('; ')}` });
        return jsonReply(200, checkExpectations(engine.requests.snapshot(after), expectations.expectations) satisfies ExpectationReport);
      },
    },
  ];
}
