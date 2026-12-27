import { DarkTheme, DefaultTheme, type Theme } from '@react-navigation/native';
import { useEffect, useMemo, type ComponentType } from 'react';
import { StatusBar } from 'react-native';

import { AppLock } from '@features/app-lock'; // @tempo-feature:app-lock
import { ComponentListScreen, ComponentPreviewScreen } from '@features/component-preview'; // @tempo-feature:storybook
import { DebugMenuScreen, NetworkLogScreen, useShakeToOpenDebugMenu } from '@features/debug';
import { DynamicFormFlowScreen } from '@features/dynamic-forms'; // @tempo-feature:dynamic-forms
import { WebViewScreen } from '@features/webview'; // @tempo-feature:webview
import { linking, startPendingLinkResume } from '@navigation/linking';
import { navigationRef } from '@navigation/navigationRef';
import { createRootNavigator } from '@navigation/RootNavigator';
import { startNetworkMonitoring } from '@services/network/network';
import { flushPushLinks } from '@services/push/routing'; // @tempo-feature:push-notifications
import { useAppTheme } from '@theme/index';

import { initFormDrafts } from './bootstrap/initFormDrafts'; // @tempo-feature:dynamic-forms
import { useSecurityStore } from './bootstrap/securityStore';
import { useBootstrap, type BootstrapState } from './bootstrap/useBootstrap';
import { AppProviders } from './providers/AppProviders';
import { StartAnimation } from './providers/StartAnimation';
import { UpdateNotice } from './providers/UpdateNotice';
import { ForceUpdateScreen } from './screens/ForceUpdateScreen';
import { MaintenanceScreen } from './screens/MaintenanceScreen';
import { NotFoundScreen } from './screens/NotFoundScreen';
import { SecurityErrorScreen } from './screens/SecurityErrorScreen';
import { StartupErrorScreen } from './screens/StartupErrorScreen';

const Navigation = createRootNavigator({
  ForceUpdate: ForceUpdateScreen,
  Maintenance: MaintenanceScreen,
  NotFound: NotFoundScreen,
  DebugMenu: DebugMenuScreen,
  NetworkLog: NetworkLogScreen,
  ComponentList: ComponentListScreen, // @tempo-feature:storybook
  ComponentPreview: ComponentPreviewScreen, // @tempo-feature:storybook
  WebView: WebViewScreen, // @tempo-feature:webview
  DynamicFormFlow: DynamicFormFlowScreen, // @tempo-feature:dynamic-forms
});

// Metro drops this branch from release bundles (`__DEV__` is a compile-time false), so the
// Rozenite plugins never ship. They need storage, hence they mount only after bootstrap.
const DevTools: ComponentType | undefined = __DEV__
  ? // eslint-disable-next-line @typescript-eslint/no-require-imports -- must stay a guarded require so release bundles exclude it
    (require('./providers/DevTools') as { DevTools: ComponentType }).DevTools
  : undefined;

function useNavigationTheme(): Theme {
  const { theme } = useAppTheme();
  return useMemo(() => {
    const base = theme.name === 'dark' ? DarkTheme : DefaultTheme;
    return {
      ...base,
      colors: {
        ...base.colors,
        primary: theme.colors.primary,
        background: theme.colors.background,
        card: theme.colors.surface,
        text: theme.colors.textPrimary,
        border: theme.colors.border,
        notification: theme.colors.error,
      },
    };
  }, [theme]);
}

function BlockedScreen({ state, retry }: Readonly<{ state: BootstrapState; retry: () => void }>) {
  if (state.status !== 'blocked') {
    return null;
  }
  switch (state.blockReason) {
    case 'security':
      return <SecurityErrorScreen reasons={state.securityReasons} />;
    case 'forceUpdate':
      return <ForceUpdateScreen />;
    case 'maintenance':
      return <MaintenanceScreen onRetry={retry} />;
    case 'startupError':
      return <StartupErrorScreen onRetry={retry} />;
  }
}

function AppContent({ bootstrap }: Readonly<{ bootstrap: ReturnType<typeof useBootstrap> }>) {
  const runtimeCompromise = useSecurityStore((state) => state.compromisedReasons);
  const navigationTheme = useNavigationTheme();
  const { theme } = useAppTheme();

  useEffect(() => startNetworkMonitoring(), []);
  useEffect(() => startPendingLinkResume(), []);
  useEffect(() => initFormDrafts(), []); // @tempo-feature:dynamic-forms
  // @tempo-feature:push-notifications:start
  // A notification that opened the app is routed once the navigator exists. One macrotask later,
  // so the linking listener is subscribed (same trick as the pending link replay).
  const isReady = bootstrap.status === 'ready';
  useEffect(() => {
    const timer = isReady ? setTimeout(flushPushLinks, 0) : undefined;
    return () => {
      clearTimeout(timer);
    };
  }, [isReady]);
  // @tempo-feature:push-notifications:end
  useShakeToOpenDebugMenu();

  // #region startup-gate
  if (bootstrap.status === 'loading') {
    // The start screen is still visible; nothing to draw yet.
    return null;
  }
  if (runtimeCompromise.length > 0) {
    return <SecurityErrorScreen reasons={runtimeCompromise} />;
  }
  if (bootstrap.status === 'blocked') {
    return <BlockedScreen retry={bootstrap.retry} state={bootstrap} />;
  }
  return (
    <>
      <StatusBar barStyle={theme.name === 'dark' ? 'light-content' : 'dark-content'} />
      <Navigation linking={linking} ref={navigationRef} theme={navigationTheme} />
      <UpdateNotice />
      {/* @tempo-feature:app-lock:start */}
      <AppLock />
      {/* @tempo-feature:app-lock:end */}
      {DevTools ? <DevTools /> : null}
    </>
  );
  // #endregion startup-gate
}

function StartingApp() {
  const bootstrap = useBootstrap();

  return (
    <>
      <AppContent bootstrap={bootstrap} />
      <StartAnimation status={bootstrap.status} />
    </>
  );
}

/** Application root: providers, then startup gate, then navigation. */
export function App() {
  return (
    <AppProviders>
      <StartingApp />
    </AppProviders>
  );
}
