import { renderHook } from '@testing-library/react-native';
import * as Reanimated from 'react-native-reanimated';

import { switchSizeFor, useSwitch } from './useSwitch';

const mockUseRtl = jest.fn(() => false);
jest.mock('@shared/hooks', () => ({
  ...jest.requireActual<object>('@shared/hooks'),
  useRtl: () => mockUseRtl(),
}));

const setup = (isOn: boolean) =>
  renderHook(({ isOn: isOnNow }: { isOn: boolean }) => useSwitch(isOnNow), {
    initialProps: { isOn },
  });

afterEach(() => {
  jest.restoreAllMocks();
  mockUseRtl.mockReturnValue(false);
});

describe('switchSizeFor', () => {
  it('AC-3: has the shape of iOS 26, whose thumb is long', () => {
    const { width, height, thumbWidth, thumbHeight } = switchSizeFor('ios');
    expect({ width, height }).toEqual({ width: 64, height: 28 });
    expect(thumbWidth).toBeGreaterThan(thumbHeight);
  });

  it('AC-3: has the shape of Material, whose thumb is a small circle until it is on', () => {
    const { width, height, thumbWidth, thumbHeight, offScale } = switchSizeFor('android');
    expect({ width, height }).toEqual({ width: 52, height: 32 });
    expect(thumbWidth).toBe(thumbHeight);
    expect(thumbWidth * offScale).toBeCloseTo(16);
  });
});

describe('useSwitch', () => {
  const { width, thumbWidth, inset } = switchSizeFor('ios');
  const travel = width - thumbWidth - inset * 2;
  const place = (translateX: number) => ({ transform: [{ translateX }, { scale: 1 }] });

  it('starts at its value without moving', async () => {
    const timing = jest.spyOn(Reanimated, 'withTiming');
    const { result } = await setup(true);
    expect(result.current.thumbStyle).toEqual(place(travel));
    expect(timing).not.toHaveBeenCalled();
  });

  it('slides to the other edge', async () => {
    const { result, rerender } = await setup(false);
    expect(result.current.onStyle).toEqual({ opacity: 0 });
    await rerender({ isOn: true });
    await rerender({ isOn: true });
    expect(result.current.thumbStyle).toEqual(place(travel));
    expect(result.current.onStyle).toEqual({ opacity: 1 });
  });

  it('slides the other way in Arabic', async () => {
    mockUseRtl.mockReturnValue(true);
    const { result } = await setup(true);
    expect(result.current.thumbStyle).toEqual(place(-travel));
  });

  it('AC-M-2: does not slide with Reduce Motion', async () => {
    jest.spyOn(Reanimated, 'useReducedMotion').mockReturnValue(true);
    const timing = jest.spyOn(Reanimated, 'withTiming');
    const { rerender } = await setup(false);
    await rerender({ isOn: true });
    expect(timing).toHaveBeenCalledWith(1, { duration: 0 });
  });
});
