import type { ParamListBase, TabNavigationState } from '@react-navigation/native';
import { useState, type ReactElement } from 'react';
import { Tabs } from 'react-native-screens';
import { useUnistyles } from 'react-native-unistyles';

import { useGlassSurface } from '@shared/components';
import { useRtl } from '@shared/hooks';
import { buildTypography } from '@theme/index';

import type { NativeTabDescriptors, NativeTabsNavigation } from './nativeTabsTypes';
import { TabSafeArea } from './TabSafeArea';
import { useNativeTabs } from './useNativeTabs';

const GO_TO_START = { repeatedTabSelection: { popToRoot: true, scrollToTop: true } };

// The usual size, whatever text size a person chose: this bar cannot grow, and larger words lie over
// the icons. The apps of the system keep the size of these labels too.
const { fontFamily, fontSize } = buildTypography().caption;
const label = { tabBarItemTitleFontFamily: fontFamily, tabBarItemTitleFontSize: fontSize };
const items = { normal: label, selected: label };

type NativeTabsViewProps = Readonly<{
  state: TabNavigationState<ParamListBase>;
  navigation: NativeTabsNavigation;
  descriptors: NativeTabDescriptors;
}>;

/** Draws a tab once it was opened, and keeps it after that. */
function OnceOpened({ isOpen, children }: Readonly<{ isOpen: boolean; children: ReactElement }>) {
  const [wasOpened, setWasOpened] = useState(isOpen);
  if (isOpen && !wasOpened) {
    setWasOpened(true);
  }
  return isOpen || wasOpened ? children : null;
}

/**
 * The system's tab bar with one screen per tab. On iOS 26 the bar is Liquid Glass and floats over
 * the content; before that it is the usual bar. Every tab measures its own safe area, so
 * `insets.bottom` inside it includes the bar.
 */
export function NativeTabsView({ state, navigation, descriptors }: NativeTabsViewProps) {
  const { theme } = useUnistyles();
  const isRtl = useRtl();
  const isGlass = useGlassSurface();
  const tabs = useNativeTabs({ state, navigation });
  const appearance = {
    stacked: items,
    inline: items,
    compactInline: items,
    // A color replaces the glass.
    tabBarBackgroundColor: isGlass ? undefined : theme.colors.surface,
  };

  return (
    <Tabs.Host
      navStateRequest={tabs.navStateRequest}
      rejectStaleNavStateUpdates
      onTabSelected={tabs.onTabSelected}
      onTabSelectionRejected={tabs.onTabSelectionRejected}
      direction={isRtl ? 'rtl' : 'ltr'}
      colorScheme={theme.name}
      nativeContainerStyle={{ backgroundColor: theme.colors.background }}
      ios={{ tabBarTintColor: theme.colors.primary, tabBarControllerMode: 'tabBar' }}
    >
      {state.routes.map((route) => {
        const descriptor = descriptors[route.key];
        const options = descriptor?.options;
        return (
          <Tabs.Screen
            key={route.key}
            screenKey={route.key}
            title={options?.title}
            badgeValue={options?.badge}
            tabBarItemTestID={options?.tabTestID}
            specialEffects={GO_TO_START}
            style={{ backgroundColor: theme.colors.background }}
            ios={{
              icon: options?.icon ? { type: 'sfSymbol', name: options.icon } : undefined,
              selectedIcon: options?.selectedIcon
                ? { type: 'sfSymbol', name: options.selectedIcon }
                : undefined,
              standardAppearance: appearance,
              scrollEdgeAppearance: appearance,
              // Screens add the inset themselves, the same way on both platforms.
              overrideScrollViewContentInsetAdjustmentBehavior: false,
            }}
          >
            <OnceOpened isOpen={route.key === tabs.focusedKey}>
              <TabSafeArea>{descriptor?.render()}</TabSafeArea>
            </OnceOpened>
          </Tabs.Screen>
        );
      })}
    </Tabs.Host>
  );
}
