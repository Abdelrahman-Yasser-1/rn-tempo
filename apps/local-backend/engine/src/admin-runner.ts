import type { AdminRoute } from './admin.ts';
import { jsonReply, problemReply, readJson } from './http.ts';
import { generateCode } from './runner/codegen.ts';
import { CurlError, parseCurl } from './runner/curl.ts';
import { CODE_TARGETS, parseRunnerRequest } from './runner/request.ts';
import type { CodeTarget, CurlParse, GeneratedCode } from './shared/admin-api.ts';

const isTarget = (value: unknown): value is CodeTarget => typeof value === 'string' && (CODE_TARGETS as readonly string[]).includes(value);

/**
 * The request runner's text tools (T17.E4): reading a pasted cURL command into a request, and writing a request as code
 * for the Code sheet. Both only transform text the caller sends (nothing is sent or read from disk), so any role can use them.
 */
export function adminRunnerRoutes(): AdminRoute[] {
  return [
    {
      method: 'POST',
      pattern: '/runner/parse-curl',
      handler: (ctx) => {
        const parsed = readJson(ctx);
        if (!parsed.ok) return parsed.reply;
        const command = typeof parsed.value === 'object' && parsed.value !== null ? (parsed.value as { command?: unknown }).command : undefined;
        if (typeof command !== 'string' || command.trim() === '') return problemReply(400, { detail: 'Send { "command": "curl …" }.' });
        try {
          return jsonReply(200, parseCurl(command) satisfies CurlParse);
        } catch (error) {
          if (error instanceof CurlError) return problemReply(400, { detail: error.message });
          throw error;
        }
      },
    },
    {
      method: 'POST',
      pattern: '/runner/code',
      handler: (ctx) => {
        const parsed = readJson(ctx);
        if (!parsed.ok) return parsed.reply;
        const input = typeof parsed.value === 'object' && parsed.value !== null ? (parsed.value as { request?: unknown; target?: unknown }) : {};
        if (!isTarget(input.target)) return problemReply(400, { detail: `"target" is one of ${CODE_TARGETS.join(', ')}.` });
        const request = parseRunnerRequest(input.request);
        if (!request.ok) return problemReply(400, { detail: `Invalid request: ${request.problems.join('; ')}` });
        return jsonReply(200, generateCode(request.request, input.target) satisfies GeneratedCode);
      },
    },
  ];
}
