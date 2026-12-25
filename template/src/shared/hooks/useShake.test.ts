import { renderHook } from '@testing-library/react-native';
import * as Reanimated from 'react-native-reanimated';

import { useShake } from './useShake';

type Props = Readonly<{ isWrong: boolean }>;

const setup = (isWrong: boolean) =>
  renderHook(({ isWrong: isWrongNow }: Props) => useShake(isWrongNow), {
    initialProps: { isWrong },
  });

describe('useShake', () => {
  const shakes = () => jest.spyOn(Reanimated, 'withSequence');

  afterEach(() => {
    jest.restoreAllMocks();
  });

  it('shakes when something becomes wrong', async () => {
    const sequence = shakes();
    const { rerender } = await setup(false);
    expect(sequence).not.toHaveBeenCalled();
    await rerender({ isWrong: true });
    expect(sequence).toHaveBeenCalledTimes(1);
  });

  it('does not shake again while it stays wrong, but does the next time', async () => {
    const sequence = shakes();
    const { rerender } = await setup(false);
    await rerender({ isWrong: true });
    await rerender({ isWrong: true });
    expect(sequence).toHaveBeenCalledTimes(1);
    await rerender({ isWrong: false });
    await rerender({ isWrong: true });
    expect(sequence).toHaveBeenCalledTimes(2);
  });

  it('does not shake what is already wrong when the screen opens', async () => {
    const sequence = shakes();
    await setup(true);
    expect(sequence).not.toHaveBeenCalled();
  });

  it('AC-M-2: stays still with Reduce Motion', async () => {
    jest.spyOn(Reanimated, 'useReducedMotion').mockReturnValue(true);
    const sequence = shakes();
    const { result, rerender } = await setup(false);
    await rerender({ isWrong: true });
    expect(sequence).not.toHaveBeenCalled();
    expect(result.current).toEqual({ transform: [{ translateX: 0 }] });
  });
});
