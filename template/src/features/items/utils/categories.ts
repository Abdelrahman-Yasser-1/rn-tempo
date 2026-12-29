import type { Palette } from '@theme/palette';
import type { AppTheme } from '@theme/tokens';

/** The categories of the sample catalog that have a colour of their own. */
const TINTS = new Map<string, keyof Palette['tints']>([
  ['beauty', 'rose'],
  ['fragrances', 'violet'],
  ['furniture', 'green'],
  ['groceries', 'amber'],
]);

/** The ground behind a picture. A category that the app does not know gets a grey one. */
export function categoryTint(theme: AppTheme, category: string): string {
  const tint = TINTS.get(category);
  if (tint === undefined) {
    return theme.colors.surfaceVariant;
  }
  const [light, dark] = theme.palette.tints[tint];
  return theme.name === 'dark' ? dark : light;
}

/** Categories are texts of the server. They start with a capital, like other words on a chip. */
export function categoryLabel(category: string, language: string): string {
  return category.charAt(0).toLocaleUpperCase(language) + category.slice(1);
}
