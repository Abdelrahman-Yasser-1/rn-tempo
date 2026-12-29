import { BottomTabBarHeightContext } from '@react-navigation/bottom-tabs';
import { use, useMemo, type ReactNode } from 'react';
import {
  SafeAreaInsetsContext,
  SafeAreaProvider,
  useSafeAreaFrame,
  useSafeAreaInsets,
} from 'react-native-safe-area-context';

import { useReportTabBar } from '@services/toast/tabBarRoom';

/**
 * The system's bar of an iPhone is part of the inset of a tab. The bar of Android is drawn by the
 * app, so its height is put into that inset here.
 */
function TabInsets({ children }: Readonly<{ children: ReactNode }>) {
  const insets = useSafeAreaInsets();
  const ownHeight = use(BottomTabBarHeightContext) ?? 0;
  const bottom = Math.max(insets.bottom, ownHeight);
  const withBar = useMemo(() => ({ ...insets, bottom }), [insets, bottom]);
  useReportTabBar(bottom);
  return <SafeAreaInsetsContext value={withBar}>{children}</SafeAreaInsetsContext>;
}

/**
 * Every tab measures its own safe area. The bar floats over the page, and `insets.bottom` includes
 * it on both platforms, so a page can run below the bar and still end above it.
 */
export function TabSafeArea({ children }: Readonly<{ children: ReactNode }>) {
  const insets = useSafeAreaInsets();
  const frame = useSafeAreaFrame();
  // With the outer values it draws at once; its own arrive right after.
  return (
    <SafeAreaProvider initialMetrics={{ insets, frame }}>
      <TabInsets>{children}</TabInsets>
    </SafeAreaProvider>
  );
}
