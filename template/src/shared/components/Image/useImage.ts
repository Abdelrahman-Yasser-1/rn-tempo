import { useEffect, useState } from 'react';

import { selectIsOnline, useNetworkStore } from '@services/network/network';

import type { ImageProps } from './types';

/** A stable identity for the source, so a new source starts loading again. */
function sourceKey(source: ImageProps['source']): string {
  return typeof source === 'number' ? String(source) : (source.uri ?? '');
}

/**
 * Load state of an image: loading until the native view reports `onLoad`, failed after `onError`,
 * or at once without an address. The state is tied to the source, so changing the source resets it
 * without an effect. A failed image loads again when the connection is back.
 */
export function useImage(source: ImageProps['source']) {
  const key = sourceKey(source);
  const [loadedKey, setLoadedKey] = useState<string>();
  const [failedKey, setFailedKey] = useState<string>();
  // The native view does not load the same address twice, so each attempt gets a new one.
  const [attempt, setAttempt] = useState(0);
  const hasAddress = key !== '';
  const hasFailed = !hasAddress || failedKey === key;
  const canLoadAgain = hasAddress && hasFailed;

  const onRetry = () => {
    setFailedKey(undefined);
    setAttempt((count) => count + 1);
  };

  useEffect(() => {
    const unsubscribe = useNetworkStore.subscribe((state, before) => {
      if (canLoadAgain && selectIsOnline(state) && !selectIsOnline(before)) {
        setFailedKey(undefined);
        setAttempt((count) => count + 1);
      }
    });
    return unsubscribe;
  }, [canLoadAgain]);

  const onLoad = () => {
    setLoadedKey(key);
  };

  const onError = () => {
    setFailedKey(key);
  };

  return {
    attempt,
    isLoading: !hasFailed && loadedKey !== key,
    hasFailed,
    canLoadAgain,
    onLoad,
    onError,
    onRetry,
  };
}
