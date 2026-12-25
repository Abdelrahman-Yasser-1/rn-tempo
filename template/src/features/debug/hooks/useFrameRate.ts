import { useCallback, useEffect, useRef, useState } from 'react';
import { useFrameCallback, useSharedValue, type FrameInfo } from 'react-native-reanimated';
import { scheduleOnRN } from 'react-native-worklets';

import {
  countFrame,
  createFrameMeter,
  skipCurrentSecond,
  type FrameMeter,
  type FrameReading,
} from '@features/debug/utils/frameMeter';
import { useAppState } from '@shared/hooks';

/** Frame rate of the UI thread. It is counted there, so a busy JS thread does not change it. */
function useUiFrameRate(isActive: boolean) {
  const [reading, setReading] = useState<FrameReading | null>(null);
  const sharedMeter = useSharedValue<FrameMeter | null>(null);

  const onFrame = useCallback(
    ({ timestamp, timeSincePreviousFrame }: FrameInfo) => {
      'worklet';
      const meter = sharedMeter.value ?? createFrameMeter();
      sharedMeter.set(meter);
      if (timeSincePreviousFrame === null) {
        skipCurrentSecond(meter);
      }
      const next = countFrame(meter, timestamp);
      if (next !== null) {
        scheduleOnRN(setReading, next);
      }
    },
    [sharedMeter],
  );
  const frames = useFrameCallback(onFrame, isActive);

  useEffect(() => {
    frames.setActive(isActive);
  }, [frames, isActive]);

  const startOver = () => {
    sharedMeter.set(null);
    setReading(null);
  };

  return { reading, startOver };
}

/** Frame rate of the JS thread: how often it is free when a frame starts. */
function useJsFrameRate(isActive: boolean) {
  const [reading, setReading] = useState<FrameReading | null>(null);
  const meterRef = useRef<FrameMeter>(createFrameMeter());

  useEffect(() => {
    if (!isActive) {
      return;
    }
    skipCurrentSecond(meterRef.current);
    let request = requestAnimationFrame(function onFrame(timestamp) {
      const next = countFrame(meterRef.current, timestamp);
      if (next !== null) {
        setReading(next);
      }
      request = requestAnimationFrame(onFrame);
    });
    return () => {
      cancelAnimationFrame(request);
    };
  }, [isActive]);

  const startOver = () => {
    meterRef.current = createFrameMeter();
    setReading(null);
  };

  return { reading, startOver };
}

/** Measures both threads while the caller is on screen and the app is in front. */
export function useFrameRate() {
  const isActive = useAppState() === 'active';
  const ui = useUiFrameRate(isActive);
  const js = useJsFrameRate(isActive);

  const startOver = () => {
    ui.startOver();
    js.startOver();
  };

  return { ui: ui.reading, js: js.reading, startOver };
}
