import { renderHook } from '@testing-library/react-native';
import * as Reanimated from 'react-native-reanimated';

import { usePop } from './usePop';

type Props = Readonly<{ value: number }>;

const setup = () => renderHook(({ value }: Props) => usePop(value), { initialProps: { value: 1 } });

describe('usePop', () => {
  afterEach(() => {
    jest.restoreAllMocks();
  });

  it('is still when it is first shown', async () => {
    const spring = jest.spyOn(Reanimated, 'withSpring');
    const { result } = await setup();
    expect(spring).not.toHaveBeenCalled();
    expect(result.current).toEqual({ transform: [{ scale: 1 }] });
  });

  it('pops when the value changes, and only then', async () => {
    const spring = jest.spyOn(Reanimated, 'withSpring');
    const { rerender } = await setup();
    await rerender({ value: 1 });
    expect(spring).not.toHaveBeenCalled();
    await rerender({ value: 2 });
    expect(spring).toHaveBeenCalledTimes(1);
  });

  it('AC-M-2: stays still with Reduce Motion', async () => {
    jest.spyOn(Reanimated, 'useReducedMotion').mockReturnValue(true);
    const spring = jest.spyOn(Reanimated, 'withSpring');
    const { result, rerender } = await setup();
    await rerender({ value: 2 });
    expect(spring).not.toHaveBeenCalled();
    expect(result.current).toEqual({ transform: [{ scale: 1 }] });
  });
});
