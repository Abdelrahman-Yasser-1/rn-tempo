import { createNativeStackNavigator } from '@react-navigation/native-stack';

import { HomeScreen } from '@features/home';
import { ProfileScreen } from '@features/profile';
import { SettingsScreen } from '@features/settings';

import { LINK_PATHS } from './linking';
import { ScreenErrorLayout } from './ScreenErrorLayout';

// Screens render the shared Header themselves, so native headers stay hidden in every stack.
const stackScreenOptions = { headerShown: false } as const;

// Only what is listed here shows the tab bar. The screens that open from these pages are in
// `screensAboveTabs.ts`.

/** Home tab stack. */
export function createHomeStack() {
  return createNativeStackNavigator({
    screenOptions: stackScreenOptions,
    screenLayout: ScreenErrorLayout,
    screens: {
      Home: { screen: HomeScreen, linking: LINK_PATHS.Home },
    },
  });
}

/** Profile tab stack. */
export function createProfileStack() {
  return createNativeStackNavigator({
    screenOptions: stackScreenOptions,
    screenLayout: ScreenErrorLayout,
    screens: {
      Profile: { screen: ProfileScreen, linking: LINK_PATHS.Profile },
    },
  });
}

/** Settings tab stack. */
export function createSettingsStack() {
  return createNativeStackNavigator({
    screenOptions: stackScreenOptions,
    screenLayout: ScreenErrorLayout,
    screens: {
      Settings: { screen: SettingsScreen, linking: LINK_PATHS.Settings },
    },
  });
}
