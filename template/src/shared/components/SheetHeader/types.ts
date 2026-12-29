export type SheetHeaderProps = Readonly<{
  title?: string;
  onClose: () => void;
  /** What a screen reader says for the button; "Close" when left out. */
  closeLabel?: string;
  /** Of the sheet. The button adds `.close`. */
  testID?: string;
}>;
