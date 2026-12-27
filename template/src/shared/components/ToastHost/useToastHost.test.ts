import { renderHook } from '@testing-library/react-native';

import { useReportTabBar } from '@services/toast/tabBarRoom';

import { useToastOffset } from './useToastHost';

const GAP = 8;

const renderOffset = (keyboardHeight: number) =>
  renderHook(() => useToastOffset({ inset: 34, keyboardHeight, gap: GAP }));

const showTabBar = () =>
  renderHook(() => {
    useReportTabBar(83);
  });

describe('useToastOffset', () => {
  test('AC-9: a toast is above the edge of the screen when there is no tab bar', async () => {
    const { result } = await renderOffset(0);
    expect(result.current).toBe(34 + GAP);
  });

  test('AC-9: a toast is above the tab bar, until the bar is gone', async () => {
    const { unmount } = await showTabBar();
    const { result } = await renderOffset(0);
    expect(result.current).toBe(83 + GAP);
    await unmount();
    expect(result.current).toBe(34 + GAP);
  });

  test('AC-9: a toast is above an open keyboard, which covers the tab bar', async () => {
    await showTabBar();
    const { result } = await renderOffset(300);
    expect(result.current).toBe(300 + GAP);
  });
});
