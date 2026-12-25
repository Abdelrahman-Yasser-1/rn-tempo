import { useEffect, useState } from 'react';

import { ANIMATION_DURATION_MS } from '@shared/constants/motion';

/** Whether a toast has reached its place. The library fades it on the way in and out. */
export function useIsInPlace(isVisible: boolean): boolean {
  const [hasArrived, setHasArrived] = useState(false);

  useEffect(() => {
    const timer = setTimeout(() => {
      setHasArrived(isVisible);
    }, ANIMATION_DURATION_MS);
    return () => {
      clearTimeout(timer);
      setHasArrived(false);
    };
  }, [isVisible]);

  return isVisible && hasArrived;
}
