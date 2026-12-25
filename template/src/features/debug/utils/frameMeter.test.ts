import { countFrame, createFrameMeter, skipCurrentSecond, type FrameReading } from './frameMeter';

const FRAME_MS = 1000 / 60;

/** Draws frames until `until`, one every `gap` ms, and returns the readings. */
function draw(
  meter: ReturnType<typeof createFrameMeter>,
  { from, until, gap = FRAME_MS }: { from: number; until: number; gap?: number },
): FrameReading[] {
  const readings: FrameReading[] = [];
  for (let time = from; time <= until; time += gap) {
    const reading = countFrame(meter, time);
    if (reading !== null) {
      readings.push(reading);
    }
  }
  return readings;
}

describe('frameMeter', () => {
  it('says nothing before a whole second has passed', () => {
    const meter = createFrameMeter();

    expect(draw(meter, { from: 0, until: 900 })).toEqual([]);
  });

  it('gives one reading a second, 60 for a thread that keeps up', () => {
    const readings = draw(createFrameMeter(), { from: 5000, until: 8100 });

    expect(readings).toHaveLength(3);
    for (const reading of readings) {
      expect(reading.now).toBeCloseTo(60, 0);
      expect(reading.average).toBeCloseTo(60, 0);
      expect(reading.worst).toBeCloseTo(60, 0);
    }
  });

  it('keeps the worst second after the thread has recovered', () => {
    const meter = createFrameMeter();
    draw(meter, { from: 0, until: 1010 });
    // Half of the frames are missing for one second.
    draw(meter, { from: 1040, until: 2050, gap: 2 * FRAME_MS });
    const last = draw(meter, { from: 2070, until: 6000 }).at(-1);

    expect(last?.now).toBeCloseTo(60, 0);
    expect(last?.worst).toBeLessThan(35);
    expect(last?.average).toBeGreaterThan(50);
    expect(last?.average).toBeLessThan(58);
  });

  it('counts a frozen thread as the time it was frozen, not as one bad second', () => {
    const meter = createFrameMeter();
    draw(meter, { from: 0, until: 1010 });

    // Nothing for three seconds, then one frame.
    const reading = countFrame(meter, 4010);

    expect(reading?.now).toBeLessThan(1);
    expect(reading?.average).toBeLessThan(20);
  });

  it('leaves out the time while the app was in the background', () => {
    const meter = createFrameMeter();
    draw(meter, { from: 0, until: 1010 });

    skipCurrentSecond(meter);
    const readings = draw(meter, { from: 60_000, until: 61_100 });

    expect(readings).toHaveLength(1);
    expect(readings[0]?.worst).toBeCloseTo(60, 0);
    expect(readings[0]?.average).toBeCloseTo(60, 0);
  });
});
