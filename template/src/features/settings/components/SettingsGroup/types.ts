import type { ReactNode } from 'react';

export type SettingsGroupProps = Readonly<{
  /** Names the group. Leave it out when the only row says enough. */
  title?: string;
  children: ReactNode;
}>;
