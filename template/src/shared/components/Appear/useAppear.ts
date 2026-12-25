import { useState } from 'react';

/** Whether the placeholder was shown. Content that was there from the start does not move. */
export function useAppear(isReady: boolean) {
  const [wasWaiting] = useState(!isReady);
  return { wasWaiting };
}
