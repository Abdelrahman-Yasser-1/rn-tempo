import { renderHook } from '@testing-library/react-native';

import * as rtl from '@shared/hooks/useRtl';

import { useStepper } from './useStepper';

describe('useStepper', () => {
  afterEach(() => {
    jest.restoreAllMocks();
  });

  it('keeps the current step inside the flow', async () => {
    const { result: below } = await renderHook(() => useStepper(3, -4));
    const { result: above } = await renderHook(() => useStepper(3, 9));
    expect(below.current.position).toBe(0);
    expect(above.current.position).toBe(2);
  });

  it('AC-M-1: moves the bar out by what is left, without changing its size', async () => {
    const { result } = await renderHook(() => useStepper(4, 0));
    expect(result.current.fillStyle).toEqual({ transform: [{ translateX: '-75%' }] });
  });

  it('fills from the right in Arabic', async () => {
    jest.spyOn(rtl, 'useRtl').mockReturnValue(true);
    const { result } = await renderHook(() => useStepper(4, 0));
    expect(result.current.fillStyle).toEqual({ transform: [{ translateX: '75%' }] });
  });

  it('has a full bar on the last step, and does not fail without steps', async () => {
    const { result: last } = await renderHook(() => useStepper(4, 3));
    const { result: none } = await renderHook(() => useStepper(0, 0));
    expect(last.current.fillStyle).toEqual({ transform: [{ translateX: '0%' }] });
    expect(none.current.position).toBe(0);
  });
});
