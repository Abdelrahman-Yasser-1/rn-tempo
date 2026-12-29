export type LoadFailedProps = Readonly<{
  /** What went wrong. Without a connection the text says that instead. */
  error?: unknown;
  /** Already translated; defaults to "Could not load". */
  title?: string;
  onRetry: () => void;
  testID?: string;
}>;
