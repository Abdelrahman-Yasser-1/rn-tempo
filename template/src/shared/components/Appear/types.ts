import type { ReactNode } from 'react';

export type AppearProps = Readonly<{
  /** False while a placeholder stands in for the content. */
  isReady: boolean;
  placeholder: ReactNode;
  children: ReactNode;
  testID?: string;
}>;
