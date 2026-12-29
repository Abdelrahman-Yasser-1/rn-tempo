import { act, renderHook } from '@testing-library/react-native';
import { createElement, type ReactNode } from 'react';
import type { LayoutChangeEvent } from 'react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import { useGlassSurface } from '@shared/components/GlassSurface';
import { HEADER_MIN_HEIGHT } from '@shared/constants/touch';

import type { ScreenPreset } from './types';
import { useScreen } from './useScreen';

jest.mock('@shared/components/GlassSurface', () => ({ useGlassSurface: jest.fn() }));

const TOP = 50;
const BOTTOM = 34;

function Phone({ children }: Readonly<{ children: ReactNode }>) {
  const metrics = {
    insets: { top: TOP, bottom: BOTTOM, left: 0, right: 0 },
    frame: { x: 0, y: 0, width: 390, height: 844 },
  };
  return createElement(SafeAreaProvider, { initialMetrics: metrics }, children);
}

const setup = ({
  isGlass = false,
  preset = 'scroll',
  hasFooter = false,
  isUnderHeader = false,
  hasLargeTitle = false,
}: Readonly<{
  isGlass?: boolean;
  preset?: ScreenPreset;
  hasFooter?: boolean;
  isUnderHeader?: boolean;
  hasLargeTitle?: boolean;
}>) => {
  jest.mocked(useGlassSurface).mockReturnValue(isGlass);
  return renderHook(
    () =>
      useScreen({
        preset,
        hasHeader: true,
        hasFooter,
        isUnderHeader,
        hasLargeTitle,
        safeAreaEdges: ['top', 'bottom'],
      }),
    { wrapper: Phone },
  );
};

describe('useScreen', () => {
  it.each([true, false])(
    'AC-6: starts a large title where the bar is, glass: %s',
    async (isGlass) => {
      const { result } = await setup({ isGlass, hasLargeTitle: true });
      expect(result.current.isHeaderFloating).toBe(true);
      expect(result.current.insets.top).toBe(result.current.insets.safeTop);
    },
  );

  it.each([true, false])('lets a picture start behind the header, glass: %s', async (isGlass) => {
    const { result } = await setup({ isGlass, isUnderHeader: true });
    expect(result.current.edges).toEqual([]);
    expect(result.current.isHeaderFloating).toBe(true);
    expect(result.current.insets.top).toBe(0);
  });

  it('AC-G-5: lets scrolling content pass under the tab bar and end above it', async () => {
    const { result } = await setup({});
    expect(result.current.edges).toEqual(['top']);
    expect(result.current.insets.bottom).toBe(BOTTOM);
    expect(result.current.fixedBottom).toBe(0);
  });

  it('AC-8: leaves the bottom of the screen to the buttons that stay there', async () => {
    const { result } = await setup({ hasFooter: true });
    expect(result.current.insets.bottom).toBe(0);
    expect(result.current.footer.insetBottom).toBe(BOTTOM);
  });

  it('AC-G-5: leaves the end of a list to the list', async () => {
    const { result } = await setup({ preset: 'list' });
    expect(result.current.edges).toEqual(['top']);
    expect(result.current.insets.bottom).toBe(0);
    expect(result.current.fixedBottom).toBe(0);
  });

  it('insets a fixed screen on every edge it asks for', async () => {
    const { result } = await setup({ preset: 'fixed', isGlass: true });
    expect(result.current.edges).toEqual(['top']);
    expect(result.current.fixedBottom).toBe(BOTTOM);
    expect(result.current.isHeaderFloating).toBe(false);
  });

  it('AC-G-2: puts the header above the content where there is no glass', async () => {
    const { result } = await setup({});
    expect(result.current.isHeaderFloating).toBe(false);
    expect(result.current.insets.top).toBe(0);
  });

  it('AC-G-1: floats the header over the content, which starts below it', async () => {
    const { result } = await setup({ isGlass: true });
    expect(result.current.isHeaderFloating).toBe(true);
    expect(result.current.edges).toEqual([]);
    expect(result.current.insets.top).toBe(TOP + HEADER_MIN_HEIGHT);
  });

  it('follows the height of the header, which grows with the text size', async () => {
    const { result } = await setup({ isGlass: true });
    await act(() => {
      result.current.onHeaderLayout({
        nativeEvent: { layout: { x: 0, y: 0, width: 390, height: 90 } },
      } as LayoutChangeEvent);
    });
    expect(result.current.insets.top).toBe(TOP + 90);
    expect(result.current.indicatorInsets.top).toBe(90);
  });
});
