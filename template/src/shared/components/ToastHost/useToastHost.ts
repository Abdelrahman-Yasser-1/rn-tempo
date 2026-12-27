import { useEffect, useState } from 'react';

import { useTabBarRoom } from '@services/toast/tabBarRoom';
import { MOTION_MS } from '@shared/constants/motion';

/** Whether a toast has reached its place. The library fades it on the way in and out. */
export function useIsInPlace(isVisible: boolean): boolean {
  const [hasArrived, setHasArrived] = useState(false);

  useEffect(() => {
    const timer = setTimeout(() => {
      setHasArrived(isVisible);
    }, MOTION_MS.base);
    return () => {
      clearTimeout(timer);
      setHasArrived(false);
    };
  }, [isVisible]);

  return isVisible && hasArrived;
}

type ToastOffsetParams = Readonly<{
  /** What the system keeps clear at the bottom of the screen. */
  inset: number;
  keyboardHeight: number;
  gap: number;
}>;

/**
 * How far from the bottom of the screen a toast ends: above the tab bar, or above the keyboard,
 * which covers that bar.
 */
export function useToastOffset({ inset, keyboardHeight, gap }: ToastOffsetParams): number {
  const tabBar = useTabBarRoom();
  return Math.max(inset, tabBar, keyboardHeight) + gap;
}
