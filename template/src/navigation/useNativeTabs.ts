import {
  CommonActions,
  type ParamListBase,
  type TabNavigationState,
} from '@react-navigation/native';
import { useState } from 'react';
import type { NativeSyntheticEvent } from 'react-native';
import type { TabSelectedEvent, TabSelectionRejectedEvent } from 'react-native-screens';

import type { NativeTabsNavigation } from './nativeTabsTypes';

type Params = Readonly<{
  state: TabNavigationState<ParamListBase>;
  navigation: NativeTabsNavigation;
}>;

/**
 * Keeps React Navigation and the system's tab bar on the same tab. The bar decides: a tap changes
 * it first, and it numbers every change (`provenance`). The app asks for a tab together with the
 * number it last heard, so the bar can refuse a request that a newer tap has overtaken.
 */
export function useNativeTabs({ state, navigation }: Params) {
  const [provenance, setProvenance] = useState(0);
  const focusedKey = state.routes[state.index]?.key ?? '';

  const follow = (selectedKey: string, newProvenance: number) => {
    setProvenance(newProvenance);
    const route = state.routes.find(({ key }) => key === selectedKey);
    if (route !== undefined && route.key !== focusedKey) {
      navigation.dispatch({
        ...CommonActions.navigate(route.name, route.params),
        target: state.key,
      });
    }
  };

  const onTabSelected = ({ nativeEvent }: NativeSyntheticEvent<TabSelectedEvent>) => {
    const { selectedScreenKey, provenance: newProvenance, actionOrigin } = nativeEvent;
    if (actionOrigin === 'user') {
      navigation.emit({ type: 'tabPress', target: selectedScreenKey, data: { origin: 'native' } });
    }
    if (actionOrigin === 'programmatic-js') {
      setProvenance(newProvenance);
      return;
    }
    follow(selectedScreenKey, newProvenance);
  };

  const onTabSelectionRejected = ({
    nativeEvent,
  }: NativeSyntheticEvent<TabSelectionRejectedEvent>) => {
    follow(nativeEvent.selectedScreenKey, nativeEvent.provenance);
  };

  return {
    focusedKey,
    navStateRequest: { selectedScreenKey: focusedKey, baseProvenance: provenance },
    onTabSelected,
    onTabSelectionRejected,
  };
}
