import type { ReactNode } from 'react';
import type { StyleProp, ViewStyle } from 'react-native';

import type { ColorTokens } from '@theme/tokens';

export type GlassSurfaceProps = Readonly<{
  /** Shape and layout, with and without glass. A background here would cover the glass. */
  style?: StyleProp<ViewStyle>;
  /** Replaces the solid look that phones without glass get. */
  solidStyle?: StyleProp<ViewStyle>;
  /** Color token laid over the glass, for a main action. */
  tint?: keyof ColorTokens;
  /** The glass answers a touch by itself. For buttons. */
  interactive?: boolean;
  /**
   * `false` while the surface or a view around it fades: glass does not survive that. It appears
   * in the way of the system once this is `true` again.
   */
  isInPlace?: boolean;
  testID?: string;
  children?: ReactNode;
}>;
