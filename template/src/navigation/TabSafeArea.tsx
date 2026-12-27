import { BottomTabBarHeightContext } from '@react-navigation/bottom-tabs';
import { use, type ReactNode } from 'react';
import {
  SafeAreaProvider,
  useSafeAreaFrame,
  useSafeAreaInsets,
} from 'react-native-safe-area-context';

import { useReportTabBar } from '@services/toast/tabBarRoom';

/** The system's bar is part of the inset of a tab. The bar of Android has a height of its own. */
function ReportTabBar({ children }: Readonly<{ children: ReactNode }>) {
  const insets = useSafeAreaInsets();
  const ownHeight = use(BottomTabBarHeightContext);
  useReportTabBar(ownHeight ?? insets.bottom);
  return children;
}

/**
 * Every tab measures its own safe area. Below a bar that takes its own room nothing is left to
 * keep clear, and under a bar that floats the inset includes it. Without this the content above
 * the bar would keep clear of the screen's edge a second time, an empty band.
 */
export function TabSafeArea({ children }: Readonly<{ children: ReactNode }>) {
  const insets = useSafeAreaInsets();
  const frame = useSafeAreaFrame();
  // With the outer values it draws at once; its own arrive right after.
  return (
    <SafeAreaProvider initialMetrics={{ insets, frame }}>
      <ReportTabBar>{children}</ReportTabBar>
    </SafeAreaProvider>
  );
}
