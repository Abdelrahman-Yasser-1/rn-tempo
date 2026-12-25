import { renderHook } from '@testing-library/react-native';
import * as Reanimated from 'react-native-reanimated';

import { useEntrance } from './useEntrance';

const IN_PLACE = { opacity: 1, transform: [{ translateY: 0 }] };

describe('useEntrance', () => {
  afterEach(() => {
    jest.restoreAllMocks();
  });

  it('starts hidden and a little lower, then comes into place', async () => {
    const { result, rerender } = await renderHook(() => useEntrance(true));
    expect(result.current).toEqual({ opacity: 0, transform: [{ translateY: 16 }] });
    await rerender(undefined);
    expect(result.current).toEqual(IN_PLACE);
  });

  it('is in place at once when not animated', async () => {
    const { result } = await renderHook(() => useEntrance(false));
    expect(result.current).toEqual(IN_PLACE);
  });

  it('AC-M-2: is in place at once with Reduce Motion', async () => {
    jest.spyOn(Reanimated, 'useReducedMotion').mockReturnValue(true);
    const { result } = await renderHook(() => useEntrance(true));
    expect(result.current).toEqual(IN_PLACE);
  });
});
