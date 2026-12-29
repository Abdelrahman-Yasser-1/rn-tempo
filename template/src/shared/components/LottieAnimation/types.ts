import type { AnimationName } from '@assets/animations';
import type { ColorTokens } from '@theme/tokens';

export type LottieAnimationProps = Readonly<{
  /** A file of `src/assets/animations`. */
  name: AnimationName;
  /** Width and height, in points. */
  size: number;
  /** Starts again at the end; otherwise it plays once and stays on its last picture. */
  loop?: boolean;
  /** Shows the first picture until this is false; then the animation starts. */
  waiting?: boolean;
  /** Paints the parts named `primary` in another colour of the theme. */
  color?: keyof ColorTokens;
  testID?: string;
}>;
