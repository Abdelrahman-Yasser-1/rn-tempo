import { createBottomTabNavigator } from '@react-navigation/bottom-tabs';

import { i18n } from '@services/i18n/i18n';

import { FloatingTabBar } from './FloatingTabBar';
import { createHomeStack, createProfileStack, createSettingsStack } from './stacks';
import { TabIcon } from './TabIcon';
import { TabSafeArea } from './TabSafeArea';

/**
 * Three tabs, each with its own stack. Options are functions so labels are translated at render
 * time (after i18n init), not at module load.
 */
export function createMainTabs() {
  return createBottomTabNavigator({
    tabBar: (props) => <FloatingTabBar {...props} />,
    screenOptions: { headerShown: false },
    screenLayout: ({ children }) => <TabSafeArea>{children}</TabSafeArea>,
    screens: {
      HomeTab: {
        screen: createHomeStack(),
        options: () => ({
          title: i18n.t('tabs.home', { ns: 'app' }),
          tabBarButtonTestID: 'tabs.home',
          tabBarIcon: ({ focused: isFocused, size }) => (
            <TabIcon name="home" isFocused={isFocused} size={size} />
          ),
        }),
      },
      ProfileTab: {
        screen: createProfileStack(),
        options: () => ({
          title: i18n.t('tabs.profile', { ns: 'app' }),
          tabBarButtonTestID: 'tabs.profile',
          tabBarIcon: ({ focused: isFocused, size }) => (
            <TabIcon name="user" isFocused={isFocused} size={size} />
          ),
        }),
      },
      SettingsTab: {
        screen: createSettingsStack(),
        options: () => ({
          title: i18n.t('tabs.settings', { ns: 'app' }),
          tabBarButtonTestID: 'tabs.settings',
          tabBarIcon: ({ focused: isFocused, size }) => (
            <TabIcon name="settings" isFocused={isFocused} size={size} />
          ),
        }),
      },
    },
  });
}
