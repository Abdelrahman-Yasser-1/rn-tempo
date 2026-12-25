import { i18n } from '@services/i18n/i18n';

import { createNativeTabs } from './NativeTabsNavigator';
import { createHomeStack, createProfileStack, createSettingsStack } from './stacks';

/**
 * The same three tabs as `MainTabs.tsx`, in the system's own tab bar. Options are functions so
 * labels are translated at render time (after i18n init), not at module load.
 */
export function createMainTabs() {
  return createNativeTabs({
    screens: {
      HomeTab: {
        screen: createHomeStack(),
        options: () => ({
          title: i18n.t('tabs.home', { ns: 'app' }),
          icon: 'house',
          selectedIcon: 'house.fill',
          tabTestID: 'tabs.home',
        }),
      },
      ProfileTab: {
        screen: createProfileStack(),
        options: () => ({
          title: i18n.t('tabs.profile', { ns: 'app' }),
          icon: 'person',
          selectedIcon: 'person.fill',
          tabTestID: 'tabs.profile',
        }),
      },
      SettingsTab: {
        screen: createSettingsStack(),
        options: () => ({
          title: i18n.t('tabs.settings', { ns: 'app' }),
          icon: 'gearshape',
          selectedIcon: 'gearshape.fill',
          tabTestID: 'tabs.settings',
        }),
      },
    },
  });
}
