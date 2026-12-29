import { darkTheme, lightTheme } from '@theme/themes';

import { categoryLabel, categoryGround } from './categories';

describe('categoryGround', () => {
  test('gives each known category its own ground, another one in the dark', () => {
    const known = ['beauty', 'furniture', 'groceries', 'kitchen'];
    const grounds = [lightTheme, darkTheme].flatMap((theme) =>
      known.map((category) => categoryGround(theme, category).backgroundColor),
    );

    expect(new Set(grounds).size).toBe(8);
  });

  test('AC-17: has a soft light in the middle', () => {
    expect(categoryGround(lightTheme, 'beauty').backgroundImage).toContain('radial-gradient');
  });

  test.each(['toys', '', 'constructor'])('falls back to grey for "%s"', (category) => {
    expect(categoryGround(lightTheme, category)).toEqual({
      backgroundColor: lightTheme.colors.surfaceVariant,
    });
  });
});

describe('categoryLabel', () => {
  test.each([
    ['beauty', 'en', 'Beauty'],
    ['', 'en', ''],
    ['العطور', 'ar', 'العطور'],
  ])('"%s" in %s is "%s"', (category, language, expected) => {
    expect(categoryLabel(category, language)).toBe(expected);
  });
});
