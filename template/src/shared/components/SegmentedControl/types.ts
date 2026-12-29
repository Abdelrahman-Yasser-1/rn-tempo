import type { IconName } from '@assets/generated/icons.types';

export type SegmentItem = Readonly<{
  key: string;
  label: string;
  icon?: IconName;
}>;

export type SegmentedControlProps = Readonly<{
  /** Two to four segments; extras past four are ignored. They share the width equally. */
  items: readonly SegmentItem[];
  /** Key of the selected segment. */
  value: string;
  onChange: (key: string) => void;
  /** The segments are answers to a question and not views of the page: radio buttons for a screen reader. */
  choice?: boolean;
  /** Name of the question for a screen reader. */
  accessibilityLabel?: string;
  /** Applied to the track; segments add `.${key}`. */
  testID?: string;
}>;
