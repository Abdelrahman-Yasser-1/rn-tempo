import type { ReactNode } from 'react';

export type ListGroupProps = Readonly<{
  /** Names the group. Leave it out when the rows say enough. */
  title?: string;
  /** `ListItem` rows. One that shows nothing leaves no gap. */
  children: ReactNode;
  testID?: string;
}>;
