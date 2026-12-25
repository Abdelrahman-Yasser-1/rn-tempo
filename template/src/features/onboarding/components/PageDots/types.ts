export type PageDotsProps = Readonly<{
  /** One key for each page. */
  pages: readonly string[];
  activeIndex: number;
  /** The dots get `<testID>-0`, `<testID>-1` and so on. */
  testID?: string;
}>;
