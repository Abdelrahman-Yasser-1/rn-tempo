import type { ColorTokens } from '@theme/tokens';

export type LoaderSize = 'sm' | 'lg';
/** `spinner` is the one of the system, `brand` the moving bars of the logo. */
export type LoaderIndicator = 'spinner' | 'brand';
export type LoaderVariant = 'inline' | 'overlay';

export type LoaderProps = Readonly<{
  size?: LoaderSize;
  /** What moves; defaults to `spinner`. With reduced motion, `brand` shows the spinner too. */
  indicator?: LoaderIndicator;
  /** Color token of the spinner or the bars; defaults to `primary`. */
  color?: keyof ColorTokens;
  /** Visible caption under the spinner; also the accessibility label. */
  label?: string;
  /**
   * `inline` sits in the layout. `overlay` covers the parent (mount it as the last child of the
   * screen) with the scrim colour, blocks touches and is announced as a modal.
   */
  variant?: LoaderVariant;
  testID?: string;
}>;
