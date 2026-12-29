import { z } from 'zod';

import { defineEndpoint } from '../endpoint.ts';
import { AppConfigSchema, ThemeSchema } from '../app-config.ts';

import { unreadable } from './theme-contrast.ts';

const VERSION = /^\d{1,5}\.\d{1,5}\.\d{1,5}$/;

export const flagNameInput = z.string().regex(/^[a-zA-Z][\w.-]{0,63}$/, 'is not a flag name');
const version = z.string().regex(VERSION, 'needs a version such as 1.4.0');
const versions = z.object({ ios: version, android: version });
const storeUrl = z
  .url({ protocol: /^https$/ })
  .max(500)
  .or(z.literal(''));

function isOlder(one: string, other: string): boolean {
  const [a, b] = [one, other].map((text) => text.split('.').map(Number));
  const index = a?.findIndex((part, i) => part !== b?.[i]) ?? -1;
  return index >= 0 && (a?.[index] ?? 0) < (b?.[index] ?? 0);
}

/** Every phone reads this at its next start, so a mistake is refused here. */
const settingsInput = z
  .object({
    minSupportedVersion: versions,
    latestVersion: versions,
    maintenance: z.object({ enabled: z.boolean(), message: z.string().trim().max(500).optional() }),
    storeUrls: z.object({ ios: storeUrl, android: storeUrl }),
  })
  .superRefine(({ minSupportedVersion, latestVersion }, context) => {
    for (const platform of ['ios', 'android'] as const) {
      if (isOlder(latestVersion[platform], minSupportedVersion[platform])) {
        context.addIssue({
          code: 'custom',
          path: ['minSupportedVersion', platform],
          message: 'is newer than the latest version, so nobody could use the app',
        });
      }
    }
  });

export const readAppConfig = defineEndpoint({
  id: 'portalConfig.get',
  method: 'get',
  path: '/admin/app-config',
  summary: 'What the app reads at every start',
  tag: 'portal config',
  access: { permission: 'config:read' },
  status: 200,
  response: AppConfigSchema,
});

export const updateAppConfig = defineEndpoint({
  id: 'portalConfig.update',
  method: 'put',
  path: '/admin/app-config',
  summary: 'Change versions, maintenance and store addresses. Flags stay as they are',
  tag: 'portal config',
  access: { permission: 'config:write' },
  body: settingsInput,
  status: 200,
  response: AppConfigSchema,
});

export const updateFlags = defineEndpoint({
  id: 'portalFlags.update',
  method: 'put',
  path: '/admin/flags',
  summary: 'Replace the feature flags that differ from the app',
  tag: 'portal config',
  access: { permission: 'flags:write' },
  body: z.object({
    flags: z
      .record(flagNameInput, z.boolean())
      .refine((flags) => Object.keys(flags).length <= 200, 'has more than 200 flags'),
  }),
  status: 200,
  response: AppConfigSchema,
});

export const updateThemes = defineEndpoint({
  id: 'portalThemes.update',
  method: 'put',
  path: '/admin/themes',
  summary: 'Replace the themes the server sends to the app',
  tag: 'portal config',
  access: { permission: 'config:write' },
  body: z.object({
    themes: z
      .array(ThemeSchema)
      .max(8)
      .superRefine((themes, context) => {
        const seen = new Set<string>();
        for (const [index, theme] of themes.entries()) {
          const { id, name } = theme;
          // Keep old configuration readable and repairable. Only reject new writes here.
          for (const [language, label] of Object.entries(name)) {
            if (/[\u061c\u200b\u200e\u200f\u202a-\u202e\u2066-\u2069]/u.test(label)) {
              context.addIssue({
                code: 'custom',
                path: [index, 'name', language],
                message: 'Remove invisible direction controls',
              });
            }
          }
          if (seen.has(id)) {
            context.addIssue({
              code: 'custom',
              path: [index, 'id'],
              message: 'Duplicate theme id: ' + id,
            });
          }
          seen.add(id);
          for (const message of unreadable(theme)) {
            context.addIssue({ code: 'custom', path: [index], message });
          }
        }
      }),
  }),
  status: 200,
  response: AppConfigSchema,
});
