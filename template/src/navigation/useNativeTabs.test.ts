import type { ParamListBase, TabNavigationState } from '@react-navigation/native';
import { act, renderHook } from '@testing-library/react-native';
import type { NativeSyntheticEvent } from 'react-native';
import type { TabSelectedEvent } from 'react-native-screens';

import type { NativeTabsNavigation } from './nativeTabsTypes';
import { useNativeTabs } from './useNativeTabs';

const stateOn = (index: number): TabNavigationState<ParamListBase> => ({
  type: 'tab',
  key: 'tabs',
  index,
  routeNames: ['Home', 'Profile'],
  routes: [
    { key: 'home', name: 'Home' },
    { key: 'profile', name: 'Profile' },
  ],
  history: [],
  preloadedRouteKeys: [],
  stale: false,
});

const selected = (event: Partial<TabSelectedEvent>) =>
  ({
    nativeEvent: {
      selectedScreenKey: 'profile',
      provenance: 1,
      isRepeated: false,
      hasTriggeredSpecialEffect: false,
      actionOrigin: 'user',
      ...event,
    },
  }) as NativeSyntheticEvent<TabSelectedEvent>;

const setup = async (index = 0) => {
  const navigation = { dispatch: jest.fn(), emit: jest.fn() };
  const { result } = await renderHook(() =>
    useNativeTabs({
      state: stateOn(index),
      navigation: navigation as unknown as NativeTabsNavigation,
    }),
  );
  return { navigation, result };
};

describe('useNativeTabs', () => {
  it('opens the tab that a person tapped, and tells the screens about the tap', async () => {
    const { navigation, result } = await setup();
    await act(() => {
      result.current.onTabSelected(selected({}));
    });
    expect(navigation.emit).toHaveBeenCalledWith({
      type: 'tabPress',
      target: 'profile',
      data: { origin: 'native' },
    });
    expect(navigation.dispatch).toHaveBeenCalledWith(
      expect.objectContaining({
        target: 'tabs',
        payload: expect.objectContaining({ name: 'Profile' }) as unknown,
      }),
    );
  });

  it('asks for the next tab with the number of the last change it heard about', async () => {
    const { result } = await setup();
    expect(result.current.navStateRequest).toEqual({
      selectedScreenKey: 'home',
      baseProvenance: 0,
    });
    await act(() => {
      result.current.onTabSelected(selected({ provenance: 7 }));
    });
    expect(result.current.navStateRequest.baseProvenance).toBe(7);
  });

  it('changes nothing for a tap on the open tab, but still tells the screens', async () => {
    const { navigation, result } = await setup();
    await act(() => {
      result.current.onTabSelected(selected({ selectedScreenKey: 'home', isRepeated: true }));
    });
    expect(navigation.emit).toHaveBeenCalledTimes(1);
    expect(navigation.dispatch).not.toHaveBeenCalled();
  });

  it('does not navigate again when the bar confirms what the app asked for', async () => {
    const { navigation, result } = await setup();
    await act(() => {
      result.current.onTabSelected(selected({ actionOrigin: 'programmatic-js', provenance: 2 }));
    });
    expect(navigation.emit).not.toHaveBeenCalled();
    expect(navigation.dispatch).not.toHaveBeenCalled();
    expect(result.current.navStateRequest.baseProvenance).toBe(2);
  });

  it('goes back to the tab of the bar when the bar refuses an outdated request', async () => {
    const { navigation, result } = await setup();
    await act(() => {
      result.current.onTabSelectionRejected({
        nativeEvent: {
          selectedScreenKey: 'profile',
          provenance: 3,
          rejectedScreenKey: 'home',
          rejectedBaseProvenance: 1,
          rejectionReason: 'stale',
        },
      } as Parameters<typeof result.current.onTabSelectionRejected>[0]);
    });
    expect(navigation.dispatch).toHaveBeenCalledTimes(1);
    expect(result.current.navStateRequest.baseProvenance).toBe(3);
  });

  it('ignores a tab that no longer exists', async () => {
    const { navigation, result } = await setup();
    await act(() => {
      result.current.onTabSelected(selected({ selectedScreenKey: 'gone' }));
    });
    expect(navigation.dispatch).not.toHaveBeenCalled();
  });
});
