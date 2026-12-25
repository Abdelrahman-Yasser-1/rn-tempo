import { useEffect, useState } from 'react';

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
