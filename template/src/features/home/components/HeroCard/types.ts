export type HeroCardProps = Readonly<{
  title: string;
  /** Label of the button. */
  action: string;
  onPress: () => void;
  /** Of the button. */
  testID?: string;
}>;
