import type { ReactNode } from 'react';

import type { AnimationName } from '@assets/animations';
import type { IconName } from '@assets/generated/icons.types';

export type EmptyStateProps = Readonly<{
  icon?: IconName;
  /** An animation in place of the icon: `search` for no results, `empty` for nothing there yet. */
  animation?: Extract<AnimationName, 'empty' | 'search'>;
  /** Custom artwork above the title; replaces the icon when given. */
  illustration?: ReactNode;
  title: string;
  message?: string;
  /** Label of the optional call-to-action button. */
  actionLabel?: string;
  onAction?: () => void;
  testID?: string;
}>;
