import type { IconName } from '@assets/generated/icons.types';

export type HeaderButtonProps = Readonly<{
  icon: IconName;
  /** Required: an icon alone has no accessible name. */
  accessibilityLabel: string;
  onPress: () => void;
  /** How many new things wait behind it: above 0 it gets a dot. Say the number in `accessibilityLabel`. */
  count?: number;
  /** On a dark ground: an outline instead of a surface. */
  onColor?: boolean;
  testID?: string;
}>;
