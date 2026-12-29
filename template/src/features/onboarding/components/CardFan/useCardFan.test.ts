import { act, renderHook } from '@testing-library/react-native';
import type { LayoutChangeEvent } from 'react-native';
import * as Reanimated from 'react-native-reanimated';

import { PLACES } from '@features/onboarding/utils/fanPlaces';

import { useCardFan, useFanCard } from './useCardFan';

type Props = Readonly<{ isOpen: boolean }>;

const setup = (isOpen: boolean) =>
  renderHook((props: Props) => useCardFan(props.isOpen), { initialProps: { isOpen } });

const layout = (width: number, height: number) =>
  ({ nativeEvent: { layout: { x: 0, y: 0, width, height } } }) as LayoutChangeEvent;

describe('useCardFan', () => {
  afterEach(() => {
    jest.restoreAllMocks();
  });

  it('AC-8: opens with its slide and closes when the slide leaves', async () => {
    const { result, rerender } = await setup(false);
    expect(result.current.open.value).toBe(0);
    await rerender({ isOpen: true });
    expect(result.current.open.value).toBe(1);
    await rerender({ isOpen: false });
    expect(result.current.open.value).toBe(0);
  });

  it('AC-M-2: is open from the start with Reduce Motion', async () => {
    jest.spyOn(Reanimated, 'useReducedMotion').mockReturnValue(true);
    const spring = jest.spyOn(Reanimated, 'withSpring');
    const { result } = await setup(false);
    expect(result.current.open.value).toBe(1);
    expect(spring).not.toHaveBeenCalled();
  });

  it.each([
    ['a narrow phone', 312, 370, 0.8],
    ['large text, which leaves little height', 390, 185, 0.5],
  ])('fits the drawing on %s', async (_name, width, height, scale) => {
    const { result } = await setup(true);
    await act(() => {
      result.current.onLayout(layout(width, height));
    });
    expect(result.current.scale).toBeCloseTo(scale);
  });
});

describe('useFanCard', () => {
  it('lies in its place, turned, when the fan is open', async () => {
    const [place] = PLACES;
    const { result } = await renderHook(() => {
      const open = Reanimated.useSharedValue(1);
      return useFanCard(place, open);
    });
    expect(result.current).toEqual({
      transform: [{ translateX: 0 }, { translateY: 0 }, { rotate: '-9deg' }],
    });
  });
});
