import { useLayoutEffect, useState, type RefObject } from 'react';

/**
 * The width of an element's content box, kept current with a ResizeObserver; `null` before it is measured or where
 * there is no ResizeObserver. Layouts that depend on the room a pane has, not the window (UX-3), read it.
 */
export function useWidth(ref: RefObject<HTMLElement | null>): number | null {
  const [width, setWidth] = useState<number | null>(null);
  useLayoutEffect(() => {
    const element = ref.current;
    if (element === null || typeof ResizeObserver === 'undefined') return;
    const observer = new ResizeObserver((entries) => {
      const last = entries.at(-1);
      if (last !== undefined) setWidth(Math.round(last.contentRect.width));
    });
    observer.observe(element);
    return () => {
      observer.disconnect();
    };
  }, [ref]);
  return width;
}

/**
 * The narrowest pane that holds a request and its response side by side: a request column with a 360 px URL field,
 * its method and Send (about 560 px), the 380 px response the design asks for, and the gap between them (UX-3, M7).
 */
export const SIDE_BY_SIDE = 960;
