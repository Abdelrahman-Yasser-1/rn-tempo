import type { ReactNode } from 'react';

export type AuthLayoutProps = Readonly<{
  /** Shows a back button. The first page of the stack leaves it out and gets the logo instead. */
  onBack?: () => void;
  title: string;
  subtitle?: string;
  /** Form fields and hints; stacked with the layout's gap. */
  children?: ReactNode;
  /** The main button. It stays at the bottom, and above the keyboard while that is open. */
  action?: ReactNode;
  /** Buttons below the main one. The keyboard covers them. */
  moreActions?: ReactNode;
  /** Screen root testID, `<screen-kebab>-screen` (C14); the header gets `<screen-kebab>.header`. */
  testID?: string;
}>;
