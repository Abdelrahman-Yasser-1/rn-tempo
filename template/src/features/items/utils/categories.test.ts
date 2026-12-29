import { darkTheme, lightTheme } from '@theme/themes';

import { categoryLabel, categoryTint } from './categories';

describe('categoryTint', () => {
  test('gives each known category its own ground, another one in the dark', () => {
    const known = ['beauty', 'fragrances', 'furniture', 'groceries'];
    const grounds = [lightTheme, darkTheme].flatMap((theme) =>
      known.map((category) => categoryTint(theme, category)),
    );

    expect(new Set(grounds).size).toBe(8);
  });

  test.each(['toys', '', 'constructor'])('falls back to grey for "%s"', (category) => {
    expect(categoryTint(lightTheme, category)).toBe(lightTheme.colors.surfaceVariant);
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
