import type { Slide } from '@features/onboarding/constants';

export type SlideViewProps = Readonly<{
  slide: Slide;
  /** The slide on the screen now. Its icon pops when it arrives. */
  isActive: boolean;
  testID?: string;
}>;
