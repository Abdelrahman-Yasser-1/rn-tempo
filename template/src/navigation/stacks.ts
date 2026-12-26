import { createNativeStackNavigator } from '@react-navigation/native-stack';

import { ChangePasswordScreen, DeleteAccountScreen } from '@features/account';
import { AppLockScreen } from '@features/app-lock'; // @tempo-feature:app-lock
import { ContactScreen, HelpScreen } from '@features/help'; // @tempo-feature:help-center
import { HomeScreen } from '@features/home';
// @tempo-feature:samples:start
import {
  ItemCreateScreen,
  ItemDetailsScreen,
  ItemEditScreen,
  ItemsListScreen,
} from '@features/items';
// @tempo-feature:samples:end
import { NotificationSettingsScreen, NotificationsScreen } from '@features/notifications'; // @tempo-feature:notification-center
import { EditProfileScreen, ProfileScreen } from '@features/profile';
import {
  AboutScreen,
  LanguageScreen,
  SettingsScreen,
  // @tempo-feature:app-icons:start
  AppIconScreen,
  // @tempo-feature:app-icons:end
  TextSizeScreen,
  ThemeScreen,
} from '@features/settings';
import { WhatsNewScreen } from '@features/whats-new'; // @tempo-feature:cms

import { LINK_PATHS } from './linking';
import { ScreenErrorLayout } from './ScreenErrorLayout';

// Screens render the shared Header themselves, so native headers stay hidden in every stack.
const stackScreenOptions = { headerShown: false } as const;

/** Home tab stack. Item routes belong to the `samples` module (contract C12). */
export function createHomeStack() {
  return createNativeStackNavigator({
    screenOptions: stackScreenOptions,
    screenLayout: ScreenErrorLayout,
    screens: {
      Home: { screen: HomeScreen, linking: LINK_PATHS.Home },
      // @tempo-feature:samples:start
      ItemsList: { screen: ItemsListScreen, linking: LINK_PATHS.ItemsList },
      ItemCreate: { screen: ItemCreateScreen, linking: LINK_PATHS.ItemCreate },
      ItemDetails: {
        screen: ItemDetailsScreen,
        linking: { path: LINK_PATHS.ItemDetails, parse: { itemId: Number } },
      },
      ItemEdit: {
        screen: ItemEditScreen,
        linking: { path: LINK_PATHS.ItemEdit, parse: { itemId: Number } },
      },
      // @tempo-feature:samples:end
      // @tempo-feature:cms:start
      WhatsNew: { screen: WhatsNewScreen, linking: LINK_PATHS.WhatsNew },
      // @tempo-feature:cms:end
      // @tempo-feature:notification-center:start
      Notifications: { screen: NotificationsScreen, linking: LINK_PATHS.Notifications },
      // @tempo-feature:notification-center:end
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
      EditProfile: { screen: EditProfileScreen, linking: LINK_PATHS.EditProfile },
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
      Language: { screen: LanguageScreen, linking: LINK_PATHS.Language },
      Theme: { screen: ThemeScreen, linking: LINK_PATHS.Theme },
      // @tempo-feature:app-icons:start
      AppIcon: { screen: AppIconScreen, linking: LINK_PATHS.AppIcon },
      // @tempo-feature:app-icons:end
      // @tempo-feature:app-lock:start
      AppLock: { screen: AppLockScreen, linking: LINK_PATHS.AppLock },
      // @tempo-feature:app-lock:end
      // @tempo-feature:notification-center:start
      NotificationSettings: {
        screen: NotificationSettingsScreen,
        linking: LINK_PATHS.NotificationSettings,
      },
      // @tempo-feature:notification-center:end
      // @tempo-feature:help-center:start
      Help: { screen: HelpScreen, linking: LINK_PATHS.Help },
      Contact: { screen: ContactScreen, linking: LINK_PATHS.Contact },
      // @tempo-feature:help-center:end
      TextSize: { screen: TextSizeScreen, linking: LINK_PATHS.TextSize },
      About: { screen: AboutScreen, linking: LINK_PATHS.About },
      ChangePassword: { screen: ChangePasswordScreen, linking: LINK_PATHS.ChangePassword },
      DeleteAccount: { screen: DeleteAccountScreen, linking: LINK_PATHS.DeleteAccount },
    },
  });
}
