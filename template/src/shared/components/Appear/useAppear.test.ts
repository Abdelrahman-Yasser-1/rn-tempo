import { renderHook } from '@testing-library/react-native';

import { useAppear } from './useAppear';

type Props = Readonly<{ isReady: boolean }>;

const setup = (isReady: boolean) =>
  renderHook(({ isReady: isReadyNow }: Props) => useAppear(isReadyNow), {
    initialProps: { isReady },
  });

describe('useAppear', () => {
  it('remembers that a placeholder was shown first', async () => {
    const { result, rerender } = await setup(false);
    await rerender({ isReady: true });
    expect(result.current.wasWaiting).toBe(true);
  });

  it('says so when the content was there from the start', async () => {
    const { result } = await setup(true);
    expect(result.current.wasWaiting).toBe(false);
  });
});
