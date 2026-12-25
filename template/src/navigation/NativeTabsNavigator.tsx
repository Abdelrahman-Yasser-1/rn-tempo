import {
  createNavigatorFactory,
  TabRouter,
  useNavigationBuilder,
  type NavigatorTypeBagBase,
  type ParamListBase,
  type StaticConfig,
  type TabActionHelpers,
  type TabNavigationState,
  type TabRouterOptions,
  type TypedNavigator,
} from '@react-navigation/native';

import type {
  NativeTabEventMap,
  NativeTabOptions,
  NativeTabsProps,
  NativeTabsTypeBag,
} from './nativeTabsTypes';
import { NativeTabsView } from './NativeTabsView';

function NativeTabsNavigator(props: NativeTabsProps) {
  const { state, navigation, descriptors, render } = useNavigationBuilder<
    TabNavigationState<ParamListBase>,
    TabRouterOptions,
    TabActionHelpers<ParamListBase>,
    NativeTabOptions,
    NativeTabEventMap
  >(TabRouter, props);

  return render(<NativeTabsView state={state} navigation={navigation} descriptors={descriptors} />);
}

/**
 * Tabs drawn by the system, for iOS. React Navigation has native tabs too (`unstable`), but they
 * pass on neither the direction of the app nor test ids. Use them once they do.
 */
export function createNativeTabs<
  const ParamList extends ParamListBase,
  const NavigatorID extends string | undefined = string | undefined,
  const TypeBag extends NavigatorTypeBagBase = NativeTabsTypeBag<ParamList, NavigatorID>,
  const Config extends StaticConfig<TypeBag> = StaticConfig<TypeBag>,
>(config: Config): TypedNavigator<TypeBag, Config> {
  return createNavigatorFactory(NativeTabsNavigator)(config) as TypedNavigator<TypeBag, Config>;
}
