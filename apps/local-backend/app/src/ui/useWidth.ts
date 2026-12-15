import { useCallback, useEffect, useState } from 'react';

/**
 * The width of an element's content box, kept current with a ResizeObserver; `null` before it is measured or where
 * there is no ResizeObserver. Pass the returned ref to the element; it may mount and unmount. Layouts that depend on the
 * room a pane has, not the window, read it (UX-3).
 */
export function useWidth(): [(element: HTMLElement | null) => void, number | null] {
  const [element, setElement] = useState<HTMLElement | null>(null);
  const [width, setWidth] = useState<number | null>(null);
  const ref = useCallback((next: HTMLElement | null) => {
    setElement(next);
  }, []);
  useEffect(() => {
    if (element === null || typeof ResizeObserver === 'undefined') return;
    const observer = new ResizeObserver((entries) => {
      const last = entries.at(-1);
      if (last !== undefined) setWidth(Math.round(last.contentRect.width));
    });
    observer.observe(element);
    return () => {
      observer.disconnect();
    };
  }, [element]);
  return [ref, width];
}

/**
 * The narrowest pane that holds a request and its response side by side: a request column with a 360 px URL field,
 * its method and Send (about 560 px), the 380 px response the design asks for, and the gap between them (UX-3, M7).
 */
export const SIDE_BY_SIDE = 960;
