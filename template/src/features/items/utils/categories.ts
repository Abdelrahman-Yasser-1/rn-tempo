import { groundLight } from '@theme/gradients';
import type { Palette } from '@theme/palette';
import type { AppTheme } from '@theme/tokens';

/** The categories of the sample catalog that have a colour of their own. */
const TINTS = new Map<string, keyof Palette['tints']>([
  ['beauty', 'rose'],
  ['kitchen', 'violet'],
  ['furniture', 'green'],
  ['groceries', 'amber'],
]);

type Ground = Readonly<{ backgroundColor: string; backgroundImage?: string }>;

/** The ground behind a picture. A category that the app does not know gets a plain grey one. */
export function categoryGround(theme: AppTheme, category: string): Ground {
  const tint = TINTS.get(category);
  if (tint === undefined) {
    return { backgroundColor: theme.colors.surfaceVariant };
  }
  const [center, edge] = theme.palette.tints[tint][theme.name];
  return { backgroundColor: edge, backgroundImage: groundLight(center, edge) };
}

/** Categories are texts of the server. They start with a capital, like other words on a chip. */
export function categoryLabel(category: string, language: string): string {
  return category.charAt(0).toLocaleUpperCase(language) + category.slice(1);
}
