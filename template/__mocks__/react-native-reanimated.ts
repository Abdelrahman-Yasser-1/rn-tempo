/**
 * Minimal Reanimated stand-in for Jest. Reanimated 4 cannot start its JS fallback under Jest
 * (`setCSSEventHandler` throws), so the real package and its `/mock` entry never load. Tests only
 * need the press-feedback surface: shared values update immediately and animated styles are
 * evaluated once. Auto-applied because it sits in the root `__mocks__` folder.
 */
import { useEffect, useState } from 'react';
import { ScrollView as RNScrollView, View as RNView } from 'react-native';

type SharedValue<T> = { value: T; set: (next: T) => void };

function createSharedValue<T>(initialValue: T): SharedValue<T> {
  const shared: SharedValue<T> = {
    value: initialValue,
    set(next: T) {
      shared.value = next;
    },
  };
  return shared;
}

export function useSharedValue<T>(initialValue: T): SharedValue<T> {
  const [shared] = useState(() => createSharedValue(initialValue));
  return shared;
}

/** Gesture Handler asks this about each setting of a gesture. */
export function isSharedValue(value: unknown): boolean {
  return typeof value === 'object' && value !== null && 'value' in value && 'set' in value;
}

// eslint-disable-next-line @eslint-react/no-unnecessary-use-prefix -- name mirrors the Reanimated export
export function useAnimatedStyle<T>(updater: () => T): T {
  return updater();
}

export type FrameInfo = {
  timestamp: number;
  timeSincePreviousFrame: number | null;
  timeSinceFirstFrame: number;
};

/** Calls back on every `requestAnimationFrame`, which fake timers move along. */
export function useFrameCallback(callback: (frame: FrameInfo) => void, shouldStart = true) {
  const [isActive, setIsActive] = useState(shouldStart);
  const [frameCallback] = useState(() => ({ setActive: setIsActive, isActive, callbackId: 0 }));

  useEffect(() => {
    if (!isActive) {
      return;
    }
    let first: number | null = null;
    let previous: number | null = null;
    let request = requestAnimationFrame(function onFrame(timestamp) {
      first ??= timestamp;
      callback({
        timestamp,
        timeSincePreviousFrame: previous === null ? null : timestamp - previous,
        timeSinceFirstFrame: timestamp - first,
      });
      previous = timestamp;
      request = requestAnimationFrame(onFrame);
    });
    return () => {
      cancelAnimationFrame(request);
    };
  }, [callback, isActive]);

  return frameCallback;
}

/** Views come, go and change size at once, so the builders of those animations do nothing. */
const animationBuilder = { duration: () => animationBuilder };
export const FadeIn = animationBuilder;
export const LinearTransition = animationBuilder;

/** Ends at once: the callback runs before the value is set. */
export function withTiming<T>(
  toValue: T,
  _config?: object,
  callback?: (isFinished: boolean) => void,
): T {
  callback?.(true);
  return toValue;
}

export function withSpring<T>(toValue: T): T {
  return toValue;
}

/** The value after the last step. */
export function withDelay<T>(_delayMs: number, animation: T): T {
  return animation;
}

export function withSequence<T>(...steps: readonly T[]): T | undefined {
  return steps.at(-1);
}

export function interpolate(
  value: number,
  input: readonly number[],
  output: readonly number[],
): number {
  const [inStart = 0, inEnd = 1] = input;
  const [outStart = 0, outEnd = 1] = output;
  const progress = inEnd === inStart ? 0 : (value - inStart) / (inEnd - inStart);
  return outStart + Math.min(Math.max(progress, 0), 1) * (outEnd - outStart);
}

/** Shimmer reads these at module scope; values only need to exist, nothing animates under Jest. */
export const Easing = {
  linear: (value: number) => value,
  ease: (value: number) => value,
};

export const ReduceMotion = { Never: 'never', Always: 'always', System: 'system' } as const;

export function withRepeat<T>(animation: T): T {
  return animation;
}

export function cancelAnimation(): void {
  // Nothing runs under Jest, so there is nothing to cancel.
}

// eslint-disable-next-line @eslint-react/no-unnecessary-use-prefix -- name mirrors the Reanimated export
export function useReducedMotion(): boolean {
  return false;
}

/** Native measures and reactions of the UI thread do not exist under Jest. */
// eslint-disable-next-line @eslint-react/no-unnecessary-use-prefix -- name mirrors the Reanimated export
export function useAnimatedRef() {
  return () => null;
}

export function measure(): null {
  return null;
}

export function useAnimatedReaction(): void {
  // Nothing runs under Jest, so there is nothing to react to.
}

/** Hands the event of a scroll view to the handler, as the UI thread does. */
// eslint-disable-next-line @eslint-react/no-unnecessary-use-prefix -- name mirrors the Reanimated export
export function useAnimatedScrollHandler<T>(handler: (event: T) => void) {
  return (event: { nativeEvent: T }) => {
    handler(event.nativeEvent);
  };
}

export const Extrapolation = { IDENTITY: 'identity', CLAMP: 'clamp', EXTEND: 'extend' } as const;

/** Gesture Handler wraps its own components with this; returning the component is enough here. */
export function createAnimatedComponent<T>(component: T): T {
  return component;
}

// eslint-disable-next-line import-x/no-default-export -- the mock must mirror the library's default export
export default {
  View: RNView,
  ScrollView: RNScrollView,
  createAnimatedComponent,
};
