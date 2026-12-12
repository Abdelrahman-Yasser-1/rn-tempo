import type { AdminRoute } from './admin.ts';
import type { Engine } from './engine.ts';
import { jsonReply, problemReply, readJson } from './http.ts';
import { generateCode } from './runner/codegen.ts';
import { CurlError, parseCurl } from './runner/curl.ts';
import { CODE_TARGETS, parseRunnerRequest } from './runner/request.ts';
import { prepareSend, RunnerNetworkError, RunnerSendError, sendInProcess, sendOverNetwork } from './runner/send.ts';
import type { CodeTarget, CurlParse, GeneratedCode, RunnerResponse } from './shared/admin-api.ts';

const isTarget = (value: unknown): value is CodeTarget => typeof value === 'string' && (CODE_TARGETS as readonly string[]).includes(value);

/**
 * The request runner. Its text tools (T17.E4) read a pasted cURL command into a request and write a request as code for
 * the Code sheet; they only transform text, so any role can use them. Sending (T17.E2) goes from the engine, so CORS does
 * not apply: a local engine sends to any URL, and a team server only to this backend's own API, answered in process, so
 * the server cannot be used to reach other addresses.
 */
export function adminRunnerRoutes(engine: Engine): AdminRoute[] {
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
    {
      method: 'POST',
      pattern: '/runner/send',
      handler: async (ctx) => {
        const parsed = readJson(ctx);
        if (!parsed.ok) return parsed.reply;
        try {
          const { request, settings } = prepareSend(parsed.value);
          const response = engine.publicPrefix === '' ? await sendOverNetwork(request, settings, engine.outbound) : await sendInProcess(engine, request);
          return jsonReply(200, response satisfies RunnerResponse);
        } catch (error) {
          if (error instanceof RunnerSendError) return problemReply(400, { detail: error.message });
          if (error instanceof RunnerNetworkError) return problemReply(502, { detail: error.message });
          throw error;
        }
      },
    },
  ];
}
