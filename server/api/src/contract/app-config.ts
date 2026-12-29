import { z } from 'zod';

import { defineEndpoint } from './endpoint.ts';

const perPlatform = z.object({ ios: z.string(), android: z.string() });

const hex = z.string().regex(/^#[0-9a-fA-F]{6}$/);
const label = z.string().trim().min(1).max(40);
const palette = { accent: hex, container: hex, heroFrom: hex, heroTo: hex };

export const ThemeSchema = z
  .object({
    id: z.string().regex(/^[a-z][a-z0-9-]{0,30}$/),
    name: z
      .object({ en: label })
      .catchall(label)
      .refine(
        (names) => Object.keys(names).every((key) => /^[a-z]{2}$/.test(key)),
        'Use two lowercase letters per language',
      ),
    ink: hex,
    spark: hex,
    light: z.object({ ...palette, link: hex }),
    dark: z.object({ ...palette, hero: hex }),
  })
  .meta({ id: 'Theme' });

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
    themes: z.array(ThemeSchema).optional().meta({
      description:
        'Themes that change or add to the ones of the app. Leave it out and the app keeps its own',
    }),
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
