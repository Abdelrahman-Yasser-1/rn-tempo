import { useEffect } from 'react';
import { create } from 'zustand';

const useStore = create(() => ({ height: 0 }));

/** How much of the bottom of the screen the tab bar takes, with the edge below it. */
export function useTabBarRoom(): number {
  return useStore((state) => state.height);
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
