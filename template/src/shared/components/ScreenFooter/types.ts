import type { ReactNode } from 'react';

import type { SpacingKey } from '@theme/tokens';

/** Heights of the two parts, which the scrolling page above needs too. */
export type ScreenFooterSize = Readonly<{
  /** The part that stays above the keyboard. */
  main: number;
  /** The part that goes behind it, with the edge of the screen. */
  below: number;
}>;

export type ScreenFooterProps = Readonly<{
  /** The main button. */
  children: ReactNode;
  /** Buttons that matter less, below the main one. */
  more?: ReactNode;
  /** Side margin, the same as that of the page. */
  padding: SpacingKey;
  /** What the system and the tab bar take at the bottom of the screen. */
  insetBottom: number;
  size: ScreenFooterSize;
  onSizeChange: (size: Partial<ScreenFooterSize>) => void;
  testID?: string;
}>;
