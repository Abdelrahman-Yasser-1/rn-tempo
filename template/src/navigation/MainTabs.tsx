import { createBottomTabNavigator } from '@react-navigation/bottom-tabs';

import { i18n } from '@services/i18n/i18n';
import { Icon } from '@shared/components';

import { createHomeStack, createProfileStack, createSettingsStack } from './stacks';
import { TabSafeArea } from './TabSafeArea';

/**
 * Three tabs, each with its own stack. Options are functions so labels are translated at render
 * time (after i18n init), not at module load.
 */
export function createMainTabs() {
  return createBottomTabNavigator({
    screenOptions: { headerShown: false },
    screenLayout: ({ children }) => <TabSafeArea>{children}</TabSafeArea>,
    screens: {
      HomeTab: {
        screen: createHomeStack(),
        options: () => ({
          tabBarLabel: i18n.t('tabs.home', { ns: 'app' }),
          tabBarButtonTestID: 'tabs.home',
          tabBarIcon: ({ focused: isFocused }) => (
            <Icon name="home" color={isFocused ? 'primary' : 'textSecondary'} />
          ),
        }),
      },
      ProfileTab: {
        screen: createProfileStack(),
        options: () => ({
          tabBarLabel: i18n.t('tabs.profile', { ns: 'app' }),
          tabBarButtonTestID: 'tabs.profile',
          tabBarIcon: ({ focused: isFocused }) => (
            <Icon name="user" color={isFocused ? 'primary' : 'textSecondary'} />
          ),
        }),
      },
      SettingsTab: {
        screen: createSettingsStack(),
        options: () => ({
          tabBarLabel: i18n.t('tabs.settings', { ns: 'app' }),
          tabBarButtonTestID: 'tabs.settings',
          tabBarIcon: ({ focused: isFocused }) => (
            <Icon name="settings" color={isFocused ? 'primary' : 'textSecondary'} />
          ),
        }),
      },
    },
  });
}
