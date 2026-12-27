export type ToastHostProps = Readonly<{
  /** Where toasts appear; defaults to the bottom, above the tab bar and the keyboard. */
  position?: 'top' | 'bottom';
  /** Height of the open keyboard, which toasts stay above. */
  keyboardHeight?: number;
}>;
