'use client';

import { useEffect, useState, useSyncExternalStore } from 'react';
import type { RefObject } from 'react';

const query = '(prefers-reduced-motion: reduce)';
const subscribe = (changed: () => void) => {
  const media = matchMedia(query);
  media.addEventListener('change', changed);
  return () => {
    media.removeEventListener('change', changed);
  };
};

/** True for a person who asked the system for less motion. The server does not know, so the first paint is calm. */
export const useCalm = (): boolean =>
  useSyncExternalStore(
    subscribe,
    () => matchMedia(query).matches,
    () => true,
  );

/** True from the first time that half of the element, or half of the screen, is in view. */
export function useSeen(target: RefObject<HTMLElement | null>): boolean {
  const [seen, setSeen] = useState(false);
  useEffect(() => {
    const element = target.current;
    if (element === null || seen) return undefined;
    const observer = new IntersectionObserver(
      ([entry]) => {
        if (
          entry !== undefined &&
          (entry.intersectionRatio >= 0.5 || entry.intersectionRect.height >= innerHeight / 2)
        )
          setSeen(true);
      },
      { threshold: [0.1, 0.25, 0.5, 0.75] },
    );
    observer.observe(element);
    return () => {
      observer.disconnect();
    };
  }, [target, seen]);
  return seen;
}
