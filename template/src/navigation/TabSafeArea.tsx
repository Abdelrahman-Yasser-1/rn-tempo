import type { ReactNode } from 'react';
import {
  SafeAreaProvider,
  useSafeAreaFrame,
  useSafeAreaInsets,
} from 'react-native-safe-area-context';

/**
 * Every tab measures its own safe area. Below a bar that takes its own room nothing is left to
 * keep clear, and under a bar that floats the inset includes it. Without this the content above
 * the bar would keep clear of the screen's edge a second time, an empty band.
 */
export function TabSafeArea({ children }: Readonly<{ children: ReactNode }>) {
  const insets = useSafeAreaInsets();
  const frame = useSafeAreaFrame();
  // With the outer values it draws at once; its own arrive right after.
  return <SafeAreaProvider initialMetrics={{ insets, frame }}>{children}</SafeAreaProvider>;
}
