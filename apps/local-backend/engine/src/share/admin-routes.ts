import { z } from 'zod';

import type { AdminRoute } from '../admin.ts';
import { jsonReply, problemReply, readJson, type Reply } from '../http.ts';
import { DefinitionError, issuesFromZod } from '../schema.ts';
import type { ShareStatus } from '../shared/admin-api.ts';

import { DEFAULT_RATE_LIMIT, MAX_RATE_LIMIT, type ShareManager } from './manager.ts';
import { ShareError } from './provider.ts';

/** `POST /share`: every field is optional; the defaults are a private link for 1 hour that can write. A team link also needs `team`. */
export const ShareSettingsSchema = z.strictObject({
  visibility: z.enum(['private', 'team', 'public']).default('private'),
  expiry: z.enum(['1h', '8h', '24h', 'never']).default('1h'),
  readOnly: z.boolean().default(false),
  rateLimitPerMinute: z.number().int().min(1).max(MAX_RATE_LIMIT).default(DEFAULT_RATE_LIMIT),
  /** A team link only: your team server and your own team token (made under your profile there). */
  team: z.strictObject({ server: z.string().min(1).max(2048), token: z.string().min(1).max(256) }).optional(),
});

/**
 * The share link of this backend (ADR-019): read it, start it and revoke it. Owner only, because the link opens the
 * backend to people outside this machine and the status holds the share key.
 */
export function adminShareRoutes(shares: ShareManager, errorReply: (error: unknown) => Reply): AdminRoute[] {
  const failed = (error: unknown): Reply => (error instanceof ShareError ? problemReply(error.status, { detail: error.message }) : errorReply(error));
  return [
    { method: 'GET', pattern: '/share', handler: async () => jsonReply(200, (await shares.status()) satisfies ShareStatus) },
    {
      method: 'POST',
      pattern: '/share',
      handler: async (ctx) => {
        const body = readJson(ctx);
        if (!body.ok) return body.reply;
        const parsed = ShareSettingsSchema.safeParse(body.value ?? {});
        if (!parsed.success) return errorReply(new DefinitionError('The share settings are not valid:', issuesFromZod(parsed.error)));
        try {
          return jsonReply(201, (await shares.start(parsed.data)) satisfies ShareStatus);
        } catch (error) {
          return failed(error);
        }
      },
    },
    {
      method: 'DELETE',
      pattern: '/share',
      handler: async () => ((await shares.revoke()) ? jsonReply(200, (await shares.status()) satisfies ShareStatus) : problemReply(404, { detail: 'This backend has no share link.' })),
    },
  ];
}
