import type { ImageStyle, ResizeMode, Source } from '@d11/react-native-fast-image';
import type { ReactNode } from 'react';
import type { ImageRequireSource, StyleProp } from 'react-native';

import type { RadiusKey } from '@theme/tokens';

export type ImageProps = Readonly<{
  /** Remote `{ uri }` source or a bundled `require`d asset. */
  source: Source | ImageRequireSource;
  /** Required for informative images; omit for decorative ones (hidden from screen readers). */
  accessibilityLabel?: string;
  width?: number;
  height?: number;
  /** Corner radius token. */
  radius?: RadiusKey;
  resizeMode?: ResizeMode;
  /** For a cut-out picture on a ground of its own: no grey behind it, and a drawing while it loads. */
  transparent?: boolean;
  /** Replaces the default fallback shown when loading fails. */
  fallback?: ReactNode;
  /**
   * A failed picture becomes a button that loads it again. Only where the picture is the content, and
   * never inside something that is pressed itself. It needs an `accessibilityLabel`.
   */
  retryable?: boolean;
  style?: StyleProp<ImageStyle>;
  testID?: string;
}>;
