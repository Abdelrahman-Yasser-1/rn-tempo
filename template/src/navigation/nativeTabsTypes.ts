import type {
  DefaultNavigatorOptions,
  Descriptor,
  NavigationHelpers,
  NavigationProp,
  ParamListBase,
  RouteProp,
  TabActionHelpers,
  TabNavigationState,
} from '@react-navigation/native';
import type { ComponentType } from 'react';

/** How one tab looks in the system's tab bar. Icons are names of Apple's SF Symbols. */
export type NativeTabOptions = Readonly<{
  title?: string;
  icon?: string;
  selectedIcon?: string;
  badge?: string;
  /** Test id of the button in the tab bar. */
  tabTestID?: string;
}>;

export type NativeTabEventMap = {
  /**
   * A tap in the tab bar, also on the tab that is already open. `origin` tells a stack inside the
   * tab that the system goes back to its first page by itself.
   */
  tabPress: { data: { origin: 'native' } };
};

export type NativeTabNavigationProp<
  ParamList extends ParamListBase,
  RouteName extends keyof ParamList = keyof ParamList,
  NavigatorID extends string | undefined = undefined,
> = NavigationProp<
  ParamList,
  RouteName,
  NavigatorID,
  TabNavigationState<ParamList>,
  NativeTabOptions,
  NativeTabEventMap
> &
  TabActionHelpers<ParamList>;

export type NativeTabsNavigation = NavigationHelpers<ParamListBase, NativeTabEventMap> &
  TabActionHelpers<ParamListBase>;

export type NativeTabDescriptors = Record<
  string,
  Descriptor<NativeTabOptions, NativeTabNavigationProp<ParamListBase>, RouteProp<ParamListBase>>
>;

export type NativeTabsProps = DefaultNavigatorOptions<
  ParamListBase,
  string | undefined,
  TabNavigationState<ParamListBase>,
  NativeTabOptions,
  NativeTabEventMap,
  NativeTabNavigationProp<ParamListBase>
>;

export type NativeTabsTypeBag<
  ParamList extends ParamListBase = ParamListBase,
  NavigatorID extends string | undefined = string | undefined,
> = {
  ParamList: ParamList;
  NavigatorID: NavigatorID;
  State: TabNavigationState<ParamList>;
  ScreenOptions: NativeTabOptions;
  EventMap: NativeTabEventMap;
  NavigationList: {
    [RouteName in keyof ParamList]: NativeTabNavigationProp<ParamList, RouteName, NavigatorID>;
  };
  Navigator: ComponentType<NativeTabsProps>;
};
