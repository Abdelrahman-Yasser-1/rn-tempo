const SECOND_MS = 1000;

/** Frames per second: in the last second, since the start, and in the worst second. */
export type FrameReading = { now: number; average: number; worst: number };

export type FrameMeter = {
  secondStartedAt: number | null;
  lastFrameAt: number;
  framesInSecond: number;
  measuredMs: number;
  measuredFrames: number;
  worst: number | null;
};

// Both threads use these functions, so each one says 'worklet': the UI thread runs its own copy.

export function createFrameMeter(): FrameMeter {
  'worklet';
  return {
    secondStartedAt: null,
    lastFrameAt: 0,
    framesInSecond: 0,
    measuredMs: 0,
    measuredFrames: 0,
    worst: null,
  };
}

/**
 * Forgets the second that is being counted, and keeps the ones before it. Call it when the app comes
 * back from the background, where no frames are drawn.
 */
export function skipCurrentSecond(meter: FrameMeter): void {
  'worklet';
  meter.secondStartedAt = null;
  meter.framesInSecond = 0;
}

/** Counts one frame drawn at `timestamp` (ms). Returns a reading once a second, otherwise `null`. */
export function countFrame(meter: FrameMeter, timestamp: number): FrameReading | null {
  'worklet';
  if (meter.secondStartedAt === null) {
    // The first frame starts the clock. Frames are counted by the gaps between them.
    meter.secondStartedAt = timestamp;
    meter.lastFrameAt = timestamp;
    return null;
  }
  const waitedMs = timestamp - meter.lastFrameAt;
  meter.lastFrameAt = timestamp;
  meter.framesInSecond += 1;
  const elapsedMs = timestamp - meter.secondStartedAt;
  if (elapsedMs < SECOND_MS) {
    return null;
  }
  // After a freeze of a second or more, the good frames before it must not hide it.
  const now =
    waitedMs >= SECOND_MS ? SECOND_MS / waitedMs : (meter.framesInSecond * SECOND_MS) / elapsedMs;
  meter.measuredMs += elapsedMs;
  meter.measuredFrames += meter.framesInSecond;
  meter.worst = meter.worst === null ? now : Math.min(meter.worst, now);
  meter.secondStartedAt = timestamp;
  meter.framesInSecond = 0;
  return {
    now,
    average: (meter.measuredFrames * SECOND_MS) / meter.measuredMs,
    worst: meter.worst,
  };
}
