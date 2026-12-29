import type { Slide } from '@features/onboarding/constants';

export type SlideViewProps = Readonly<{
  slide: Slide;
  /** The slide on the screen now. Its cards open out when it arrives. */
  isActive: boolean;
  testID?: string;
}>;
