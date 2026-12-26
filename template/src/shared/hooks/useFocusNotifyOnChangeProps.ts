import { useFocusEffect } from '@react-navigation/native';
import type { NotifyOnChangeProps } from '@tanstack/react-query';
import { useCallback, useReducer, useRef } from 'react';

type NotifyOnChangeValue = Exclude<NotifyOnChangeProps, () => unknown>;

/**
 * Value for a query's `notifyOnChangeProps`: a screen that is still mounted under another one in
 * the stack stops re-rendering on query updates until it is focused again (TanStack Query's React
 * Native "disable re-renders on out of focus screens" pattern). A screen that missed an update
 * renders once when it is focused again, so it never shows old data. Pass the screen's own
 * `notifyOnChangeProps` to keep it for the focused state.
 */
export function useFocusNotifyOnChangeProps(
  notifyOnChangeProps?: NotifyOnChangeProps,
): () => NotifyOnChangeValue {
  const isFocusedRef = useRef(true);
  const hasMissedUpdateRef = useRef(false);
  const [, renderAgain] = useReducer((count: number) => count + 1, 0);

  useFocusEffect(
    useCallback(() => {
      isFocusedRef.current = true;
      if (hasMissedUpdateRef.current) {
        hasMissedUpdateRef.current = false;
        renderAgain();
      }
      return () => {
        isFocusedRef.current = false;
      };
    }, []),
  );

  // The query asks only when its result has changed.
  return () => {
    hasMissedUpdateRef.current = !isFocusedRef.current;
    const resolved =
      typeof notifyOnChangeProps === 'function' ? notifyOnChangeProps() : notifyOnChangeProps;
    return isFocusedRef.current ? resolved : [];
  };
}
