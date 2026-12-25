import { isLiquidGlassSupported } from '@callstack/liquid-glass';
import { useSyncExternalStore } from 'react';
import { AccessibilityInfo } from 'react-native';

import { IS_GLASS_ENABLED } from '@shared/constants/glass';

// eslint-disable-next-line @typescript-eslint/no-unnecessary-condition -- a switch: projects may turn it off
const canShowGlass = (): boolean => IS_GLASS_ENABLED && isLiquidGlassSupported;

let isTransparencyReduced = false;

function subscribe(onChange: () => void): () => void {
  const update = (isReduced: boolean) => {
    isTransparencyReduced = isReduced;
    onChange();
  };
  const subscription = AccessibilityInfo.addEventListener('reduceTransparencyChanged', update);
  if (canShowGlass()) {
    void AccessibilityInfo.isReduceTransparencyEnabled().then(update);
  }
  return () => {
    subscription.remove();
  };
}

const getIsReduced = () => isTransparencyReduced;

/** Whether surfaces are Liquid Glass now: iOS 26 or later, and Reduce Transparency is off. */
export function useGlassSurface(): boolean {
  const isReduced = useSyncExternalStore(subscribe, getIsReduced);
  return canShowGlass() && !isReduced;
}
