export type OtpInputProps = Readonly<{
  /** Current code; digits only, at most `length` characters. */
  value: string;
  onChangeText: (value: string) => void;
  /** Called once when the last digit is there. */
  onComplete?: (value: string) => void;
  /** Number of digits; defaults to 6. */
  length?: number;
  autoFocus?: boolean;
  disabled?: boolean;
  /** Error message shown below the boxes and announced politely. */
  errorText?: string;
  testID?: string;
}>;
