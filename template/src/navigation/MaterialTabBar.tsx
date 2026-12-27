import { BottomTabBar, type BottomTabBarProps } from '@react-navigation/bottom-tabs';

/** Height of Material's navigation bar, above the edge of the screen. */
const BAR_HEIGHT = 64;
/** Above the pill and below the label. */
export const ITEM_PADDING = 6;

/** The tab bar of Android, in Material's size. */
export function MaterialTabBar(props: Readonly<BottomTabBarProps>) {
  return <BottomTabBar {...props} style={{ height: BAR_HEIGHT + props.insets.bottom }} />;
}
