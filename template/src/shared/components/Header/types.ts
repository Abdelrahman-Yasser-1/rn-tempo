import type { HeaderButtonProps } from '@shared/components/HeaderButton';

export type HeaderVariant = 'default' | 'transparent' | 'onColor';

/** A round button at the end of the header. */
export type HeaderAction = Omit<HeaderButtonProps, 'onColor'>;

export type HeaderProps = Readonly<{
  title?: string;
  /** Second line under the title. */
  subtitle?: string;
  /** Shows a back button that calls this. Its chevron follows the layout direction. */
  onBack?: () => void;
  /** Overrides the translated "Back" label of the back button. */
  backLabel?: string;
  /** Trailing icon buttons; at most three are shown. */
  actions?: readonly HeaderAction[];
  /**
   * `default` sits on the screen background, `transparent` has no background (over media), and
   * `onColor` is a dark bar (`hero`) with `onHero` content.
   */
  variant?: HeaderVariant;
  testID?: string;
}>;
