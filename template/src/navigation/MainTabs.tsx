import { createBottomTabNavigator } from '@react-navigation/bottom-tabs';

import { i18n } from '@services/i18n/i18n';

import { ITEM_PADDING, MaterialTabBar } from './MaterialTabBar';
import { createHomeStack, createProfileStack, createSettingsStack } from './stacks';
import { PILL, TabIcon } from './TabIcon';
import { TabLabel } from './TabLabel';
import { TabSafeArea } from './TabSafeArea';

/**
 * Three tabs, each with its own stack. Options are functions so labels are translated at render
 * time (after i18n init), not at module load.
 */
export function createMainTabs() {
  return createBottomTabNavigator({
    tabBar: (props) => <MaterialTabBar {...props} />,
    screenOptions: {
      headerShown: false,
      // Beside the icon, where the library puts it on wide screens, there is no room for the pill.
      tabBarLabelPosition: 'below-icon',
      tabBarIconStyle: { width: PILL.width, height: PILL.height },
      tabBarItemStyle: { paddingVertical: ITEM_PADDING },
      tabBarLabel: ({ focused: isFocused, children }) => (
        <TabLabel isFocused={isFocused}>{children}</TabLabel>
      ),
    },
    screenLayout: ({ children }) => <TabSafeArea>{children}</TabSafeArea>,
    screens: {
      HomeTab: {
        screen: createHomeStack(),
        options: () => ({
          title: i18n.t('tabs.home', { ns: 'app' }),
          tabBarButtonTestID: 'tabs.home',
          tabBarIcon: ({ focused: isFocused }) => <TabIcon name="home" isFocused={isFocused} />,
        }),
      },
      ProfileTab: {
        screen: createProfileStack(),
        options: () => ({
          title: i18n.t('tabs.profile', { ns: 'app' }),
          tabBarButtonTestID: 'tabs.profile',
          tabBarIcon: ({ focused: isFocused }) => <TabIcon name="user" isFocused={isFocused} />,
        }),
      },
      SettingsTab: {
        screen: createSettingsStack(),
        options: () => ({
          title: i18n.t('tabs.settings', { ns: 'app' }),
          tabBarButtonTestID: 'tabs.settings',
          tabBarIcon: ({ focused: isFocused }) => <TabIcon name="settings" isFocused={isFocused} />,
        }),
      },
    },
  });
}
