import { z } from 'zod';

import { FLAG_DEFAULTS, type FlagKey } from '@services/flags/flags';

const flag = z.boolean().optional();
const FLAGS_SHAPE = Object.fromEntries(
  Object.keys(FLAG_DEFAULTS).map((key) => [key, flag]),
) as Record<FlagKey, typeof flag>;
const PlatformValues = z.object({ ios: z.string(), android: z.string() });

/** Remote app configuration (contract C13 `GET /app-config`). */
export const AppConfigSchema = z.object({
  minSupportedVersion: PlatformValues,
  latestVersion: PlatformValues,
  maintenance: z.object({ enabled: z.boolean(), message: z.string().optional() }),
  // The server only sends the flags it wants to override. Flags this version does not know are dropped:
  // rejecting them would lose the version gate and maintenance in every older app.
  flags: z.object(FLAGS_SHAPE),
  storeUrls: PlatformValues,
  // @tempo-feature:remote-themes:start
  // `@services/remote-themes` reads it: a wrong theme must not cost the rest of the configuration.
  themes: z.unknown().optional(),
  // @tempo-feature:remote-themes:end
});

export type AppConfig = z.infer<typeof AppConfigSchema>;

/** Used whenever the config cannot be fetched: nothing blocks, flags fall back to code defaults. */
export const DEFAULT_APP_CONFIG: AppConfig = {
  minSupportedVersion: { ios: '0.0.0', android: '0.0.0' },
  latestVersion: { ios: '0.0.0', android: '0.0.0' },
  maintenance: { enabled: false },
  flags: {},
  storeUrls: { ios: '', android: '' },
};
