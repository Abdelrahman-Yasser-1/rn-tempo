import { useCallback, useRef, useState } from 'react';

import { useInterval } from './useInterval';

const TICK_MS = 1000;

/**
 * Counts down from `seconds` once per second after `start()`; `reset()` stops and restores it.
 * `isRunning` is derived from the rendered `remaining`, so it turns false the moment it hits 0
 * even when several ticks land before React commits.
 */
export function useCountdown(seconds: number) {
  // Timers can be suspended while the phone is in the background.
  const deadlineRef = useRef<number | null>(null);
  const [remaining, setRemaining] = useState(seconds);
  const [isStarted, setIsStarted] = useState(false);
  const isRunning = isStarted && remaining > 0;

  useInterval(
    () => {
      if (deadlineRef.current === null) {
        return;
      }
      const left = Math.max(0, Math.ceil((deadlineRef.current - Date.now()) / TICK_MS));
      if (left === 0) {
        deadlineRef.current = null;
      }
      setRemaining(left);
    },
    isRunning ? TICK_MS : null,
  );

  const start = useCallback(() => {
    if (deadlineRef.current !== null || seconds <= 0) {
      return;
    }
    deadlineRef.current = Date.now() + seconds * TICK_MS;
    setRemaining(seconds);
    setIsStarted(true);
  }, [seconds]);

  const reset = useCallback(() => {
    deadlineRef.current = null;
    setIsStarted(false);
    setRemaining(seconds);
  }, [seconds]);

  return { remaining, isRunning, start, reset };
}
