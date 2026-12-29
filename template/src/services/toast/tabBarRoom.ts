import { useEffect } from 'react';
import { create } from 'zustand';

const useStore = create(() => ({ height: 0, isCovered: false }));

/** How much of the bottom of the screen the tab bar takes, with the edge below it. */
export function useTabBarRoom(): number {
  return useStore((state) => (state.isCovered ? 0 : state.height));
}

/** Tells the toasts, which are drawn outside the tabs, how high the tab bar is. */
export function useReportTabBar(height: number): void {
  useEffect(() => {
    useStore.setState({ height });
    // Signed out there is no bar.
    return () => {
      useStore.setState({ height: 0 });
    };
  }, [height]);
}

/** Tells the toasts that a screen lies over the tabs. The bar is still there, but below it. */
export function useReportCoveredTabs(isCovered: boolean): void {
  useEffect(() => {
    useStore.setState({ isCovered });
    return () => {
      useStore.setState({ isCovered: false });
    };
  }, [isCovered]);
}
