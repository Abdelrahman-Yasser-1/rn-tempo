export type ErrorStateProps = Readonly<{
  /**
   * Anything thrown by the data layer. An `ApiError` picks a matching translated message
   * (see `getErrorMessageKey`); other values show the generic one.
   */
  error?: unknown;
  /** Shows an animation in place of the icon. Keep it off where the app itself may be broken. */
  animated?: boolean;
  /** Overrides the default translated title. */
  title?: string;
  /** Overrides the message derived from `error`. */
  message?: string;
  /** Shows a button that calls this; the label defaults to a translated "Try again". */
  onRetry?: () => void;
  retryLabel?: string;
  testID?: string;
}>;
