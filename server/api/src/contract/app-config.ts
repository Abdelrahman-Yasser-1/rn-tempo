import { z } from 'zod';

import { defineEndpoint } from './endpoint.ts';

const perPlatform = z.object({ ios: z.string(), android: z.string() });

export const AppConfigSchema = z
  .object({
    minSupportedVersion: perPlatform.meta({ description: 'Older versions must update first' }),
    latestVersion: perPlatform.meta({
      description: 'The app reads it, but does nothing with it yet',
    }),
    maintenance: z.object({ enabled: z.boolean(), message: z.string().optional() }),
    flags: z
      .record(z.string(), z.boolean())
      .meta({ description: 'Only the feature flags to override' }),
    storeUrls: perPlatform,
  })
  .meta({ id: 'AppConfig' });

export type AppConfig = z.infer<typeof AppConfigSchema>;

export const getAppConfig = defineEndpoint({
  id: 'appConfig.get',
  method: 'get',
  path: '/app-config',
  summary: 'Versions, maintenance and feature flags. The app reads it at every start',
  tag: 'app-config',
  access: 'public',
  status: 200,
  response: AppConfigSchema,
});
