import type { ColorTokens } from '@theme/tokens';

export type LogoProps = Readonly<{
  /** Of the drawing, or of the tile around it. */
  width: number;
  /** On a dark square with round corners, like an app icon. */
  tile?: boolean;
  /** Color token of the main part; defaults to the color of text on that ground. */
  color?: keyof ColorTokens;
  /** Color token of the small part. */
  accent?: keyof ColorTokens;
  /** Leave it out next to the name of the app: the logo is decoration then. */
  accessibilityLabel?: string;
  testID?: string;
}>;
