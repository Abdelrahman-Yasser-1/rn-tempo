import { renderHook } from '@testing-library/react-native';
import * as Reanimated from 'react-native-reanimated';

import { useBreathe } from './useBreathe';

describe('useBreathe', () => {
  afterEach(() => {
    jest.restoreAllMocks();
  });

  it.each([
    [true, 1],
    [false, 0],
  ])('AC-9: with isMoving %s, repeats %d animations', async (isMoving, count) => {
    const repeat = jest.spyOn(Reanimated, 'withRepeat');
    await renderHook(() => useBreathe(isMoving));
    expect(repeat).toHaveBeenCalledTimes(count);
  });

  it('AC-9: stops when it leaves the screen', async () => {
    const cancel = jest.spyOn(Reanimated, 'cancelAnimation');
    const { unmount } = await renderHook(() => useBreathe(true));
    cancel.mockClear();
    await unmount();
    expect(cancel).toHaveBeenCalledTimes(1);
  });
});
