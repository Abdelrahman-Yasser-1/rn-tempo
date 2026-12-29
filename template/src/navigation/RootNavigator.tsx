import { createStaticNavigation } from '@react-navigation/native';
import { createNativeStackNavigator } from '@react-navigation/native-stack';
import type { ComponentType } from 'react';

import { isProd } from '@config/env';

import { createAuthNavigator } from './AuthNavigator';
import { LINK_PATHS } from './linking';
import { createMainTabs } from './MainTabs';
import { RootScreenLayout } from './RootScreenLayout';
import { createHomeScreens, createProfileScreens, createSettingsScreens } from './screensAboveTabs';
import type { RootStackParamList } from './types';
import { useIsSignedIn, useIsSignedOut } from './useIsSignedIn';

declare global {
  // React Navigation reads its root param list from this global namespace.
  // eslint-disable-next-line @typescript-eslint/no-namespace -- required by React Navigation typing
  namespace ReactNavigation {
    // eslint-disable-next-line @typescript-eslint/consistent-type-definitions, @typescript-eslint/no-empty-object-type -- interface merging is required here
    interface RootParamList extends RootStackParamList {}
  }
}

/**
 * Screens that live in `src/app` are handed in by the app layer, because the `navigation` layer
 * may not import `app` (eslint boundaries).
 */
export type AppScreens = {
  ForceUpdate: ComponentType;
  Maintenance: ComponentType;
  NotFound: ComponentType;
  /** Rendered only in non-prod builds. */
  DebugMenu: ComponentType;
  NetworkLog: ComponentType;
  // @tempo-feature:storybook:start
  ComponentList: ComponentType;
  ComponentPreview: ComponentType;
  // @tempo-feature:storybook:end
  // @tempo-feature:webview:start
  /** In-app browser for `https` pages; open it with `navigate('WebView', { url, title })`. */
  WebView: ComponentType<{ route: { params: RootStackParamList['WebView'] } }>;
  // @tempo-feature:webview:end
  // @tempo-feature:dynamic-forms:start
  /** A config-driven form flow; open it with `navigate('DynamicFormFlow', { flowId })`. */
  DynamicFormFlow: ComponentType<{ route: { params: RootStackParamList['DynamicFormFlow'] } }>;
  // @tempo-feature:dynamic-forms:end
};

/** Builds the root navigator: auth/main groups gated by session, plus status and debug screens. */
export function createRootNavigator(screens: Readonly<AppScreens>) {
  const RootStack = createNativeStackNavigator({
    screenOptions: { headerShown: false },
    screenLayout: RootScreenLayout,
    groups: {
      // #region groups
      SignedOut: {
        if: useIsSignedOut,
        screens: { Auth: createAuthNavigator() },
      },
      SignedIn: {
        if: useIsSignedIn,
        screens: { Main: createMainTabs() },
      },
      // Above the tabs, so without the tab bar.
      FromHome: { if: useIsSignedIn, ...createHomeScreens() },
      FromProfile: { if: useIsSignedIn, ...createProfileScreens() },
      FromSettings: { if: useIsSignedIn, ...createSettingsScreens() },
      Status: {
        screens: {
          ForceUpdate: screens.ForceUpdate,
          Maintenance: screens.Maintenance,
        },
      },
      // Resolved at build time (not a hook): prod bundles never register the debug menu.
      ...(isProd
        ? {}
        : {
            Debug: {
              screenOptions: { presentation: 'modal' as const },
              screens: {
                DebugMenu: { screen: screens.DebugMenu, linking: LINK_PATHS.DebugMenu },
                NetworkLog: { screen: screens.NetworkLog, linking: LINK_PATHS.NetworkLog },
                // @tempo-feature:storybook:start
                ComponentList: { screen: screens.ComponentList, linking: LINK_PATHS.ComponentList },
                ComponentPreview: {
                  screen: screens.ComponentPreview,
                  linking: LINK_PATHS.ComponentPreview,
                },
                // @tempo-feature:storybook:end
              },
            },
          }),
      // #endregion groups
    },
    screens: {
      NotFound: { screen: screens.NotFound, linking: '*' },
      // @tempo-feature:webview:start
      // No deep link on purpose: a link that opens any URL would be an open redirect.
      WebView: screens.WebView,
      // @tempo-feature:webview:end
      // @tempo-feature:dynamic-forms:start
      // No deep link on purpose: a link must not open any form with any id.
      DynamicFormFlow: screens.DynamicFormFlow,
      // @tempo-feature:dynamic-forms:end
    },
  });

  return createStaticNavigation(RootStack);
}
