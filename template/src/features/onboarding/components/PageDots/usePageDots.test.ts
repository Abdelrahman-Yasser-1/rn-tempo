import { renderHook } from '@testing-library/react-native';
import * as Reanimated from 'react-native-reanimated';

import * as rtl from '@shared/hooks/useRtl';
import { px } from '@theme/index';

import { DOT_PITCH } from './styles';
import { usePageDots } from './usePageDots';

type Props = Readonly<{ index: number }>;

const setup = (index: number) =>
  renderHook(({ index: activeIndex }: Props) => usePageDots(activeIndex), {
    initialProps: { index },
  });

describe('usePageDots', () => {
  afterEach(() => {
    jest.restoreAllMocks();
  });

  it('puts the pill on the dot of the page', async () => {
    const { result } = await setup(2);
    expect(result.current.pillStyle).toEqual({ transform: [{ translateX: 2 * px(DOT_PITCH) }] });
  });

  it('goes to the left in Arabic', async () => {
    jest.spyOn(rtl, 'useRtl').mockReturnValue(true);
    const { result } = await setup(1);
    expect(result.current.pillStyle).toEqual({ transform: [{ translateX: -px(DOT_PITCH) }] });
  });

  it('AC-M-2: jumps instead of sliding with Reduce Motion', async () => {
    jest.spyOn(Reanimated, 'useReducedMotion').mockReturnValue(true);
    const timing = jest.spyOn(Reanimated, 'withTiming');
    const { rerender } = await setup(0);
    await rerender({ index: 1 });
    expect(timing).toHaveBeenLastCalledWith(px(DOT_PITCH), { duration: 0 });
  });
});
