import { act, renderHook } from '@testing-library/react-native';

import { ANIMATION_DURATION_MS } from '@shared/constants/motion';

import { useIsInPlace } from './useToastHost';

describe('useIsInPlace', () => {
  beforeEach(() => {
    jest.useFakeTimers();
  });
  afterEach(() => {
    jest.useRealTimers();
  });

  it('AC-M-1: is true only while nothing fades: after the way in, before the way out', async () => {
    const { result, rerender } = await renderHook(
      ({ isVisible }: { isVisible: boolean }) => useIsInPlace(isVisible),
      { initialProps: { isVisible: true } },
    );
    expect(result.current).toBe(false);
    await act(() => {
      jest.advanceTimersByTime(ANIMATION_DURATION_MS);
    });
    expect(result.current).toBe(true);
    await rerender({ isVisible: false });
    expect(result.current).toBe(false);
    await rerender({ isVisible: true });
    expect(result.current).toBe(false);
  });
});
