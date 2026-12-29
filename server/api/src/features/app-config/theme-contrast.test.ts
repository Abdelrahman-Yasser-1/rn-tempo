import { expect, it } from 'vitest';

import { ThemeSchema } from '../../contract/app-config.ts';
import { updateThemes } from '../../contract/admin/app-config.ts';

// Same orchid and changes as template/src/theme/remoteThemes.test.ts.
const theme = {
  id: 'sea',
  name: { en: 'Sea', ar: 'بحر' },
  ink: '#33193F',
  spark: '#F5B5CB',
  light: {
    accent: '#A955C4',
    link: '#7D3892',
    container: '#F2E6F5',
    heroFrom: '#6B3585',
    heroTo: '#26112F',
  },
  dark: {
    accent: '#D9A2EA',
    container: '#432C4F',
    hero: '#46265A',
    heroFrom: '#744292',
    heroTo: '#341B44',
  },
};

const { body } = updateThemes;
if (body === undefined) {
  throw new Error('PUT /admin/themes has no body');
}

it.each([
  [{ light: { ...theme.light, link: '#f0e0f0' } }, 'light: link cannot be read on background'],
  [{ dark: { ...theme.dark, heroFrom: '#ffeeff' } }, 'dark: onHero cannot be read on heroFrom'],
  [
    { dark: { ...theme.dark, container: '#666666' } },
    'dark: textSecondary cannot be read on primaryContainer',
  ],
  [
    { spark: '#999999', dark: { ...theme.dark, heroTo: '#555555' } },
    'dark: spark cannot be read on heroTo',
  ],
  [
    { dark: { ...theme.dark, hero: '#666666', accent: '#ffffff' } },
    'dark: hero cannot be read on a pressed button',
  ],
] as const)('AC-14: refuses unreadable colours %j', (change, reason) => {
  const bad = { ...theme, id: 'rose', ...change };
  const result = body.safeParse({ themes: [theme, bad] });
  expect(result.success).toBe(false);
  expect(result.error?.issues).toContainEqual(
    expect.objectContaining({ message: 'rose: ' + reason }),
  );
  expect(ThemeSchema.parse(bad)).toEqual(bad);
});

it('AC-13: accepts the readable palette', () => {
  expect(body.parse({ themes: [theme] })).toEqual({ themes: [theme] });
});
