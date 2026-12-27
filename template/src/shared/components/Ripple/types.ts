import type { Press } from '@shared/hooks';

export type RippleProps = Readonly<{
  /** `press` of `usePressFeedback`. */
  press: Press;
  /** Usually the colour of the text or the icon. The ripple is a light veil of it. */
  color: string;
  testID?: string;
}>;
