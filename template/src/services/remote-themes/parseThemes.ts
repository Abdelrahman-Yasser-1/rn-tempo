import { z } from 'zod';

import { logger } from '@services/logger/logger';

const hex = z.string().regex(/^#[0-9a-f]{6}$/i, 'is not a colour such as #1A2B3C');
const label = z
  .string()
  .trim()
  .min(1)
  .max(40)
  .refine(
    (name) => !/[\u061c\u200b\u200e\u200f\u202a-\u202e\u2066-\u2069]/u.test(name),
    'Remove invisible direction controls',
  );
const MAX_THEMES = 8; // PUT /admin/themes
const half = { accent: hex, container: hex, heroFrom: hex, heroTo: hex };

const RemoteThemeSchema = z.object({
  /** The id of a palette of the app changes that one. Another id adds a palette. */
  id: z.string().regex(/^[a-z][a-z0-9-]{0,30}$/),
  /** By language code. English is for the languages that are not there. */
  name: z.object({ en: label }).catchall(label),
  ink: hex,
  spark: hex,
  light: z.object({ ...half, link: hex }),
  dark: z.object({ ...half, hero: hex }),
});

export type RemoteTheme = z.infer<typeof RemoteThemeSchema>;

/** Reads the themes of the server. A wrong one is left out alone, with a warning. */
export function parseThemes(value: unknown): RemoteTheme[] {
  if (value === undefined || value === null) {
    return [];
  }
  if (!Array.isArray(value)) {
    logger.warn('The themes of the server are not a list');
    return [];
  }
  const themes = new Map<string, RemoteTheme>();
  if (value.length > MAX_THEMES) {
    logger.warn('Ignoring themes beyond the server limit of eight');
  }
  for (const item of (value as readonly unknown[]).slice(0, MAX_THEMES)) {
    const { success: isTheme, data, error } = RemoteThemeSchema.safeParse(item);
    if (isTheme) {
      themes.set(data.id, data);
    } else {
      logger.warn('Left out a theme of the server', z.prettifyError(error));
    }
  }
  return [...themes.values()];
}
