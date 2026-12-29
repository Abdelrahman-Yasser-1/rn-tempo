import { createContext, use, useMemo, useState } from 'react';
import type { LayoutChangeEvent } from 'react-native';
import {
  Extrapolation,
  interpolate,
  useAnimatedScrollHandler,
  useAnimatedStyle,
  useSharedValue,
} from 'react-native-reanimated';
import { useSafeAreaInsets, type Edge } from 'react-native-safe-area-context';

import { useGlassSurface } from '@shared/components/GlassSurface';
import type { ScreenFooterSize } from '@shared/components/ScreenFooter';
import { HEADER_MIN_HEIGHT } from '@shared/constants/touch';

import type { LargeTitle, ScreenPreset } from './types';

export const LargeTitleContext = createContext<LargeTitle | null>(null);

/** The large title of the screen around a header, or `null` when it has none. */
export function useLargeTitle() {
  return use(LargeTitleContext);
}

/** From where to where a page scrolls while the title moves into the bar. */
export function largeTitleRange(height: number): [number, number] {
  'worklet';
  // A title that is not measured yet has no height, and a range needs two different ends.
  const end = Math.max(height, 1);
  return [end / 2, end];
}

type Params = Readonly<{
  preset: ScreenPreset;
  hasHeader: boolean;
  hasFooter: boolean;
  isUnderHeader: boolean;
  hasLargeTitle: boolean;
  safeAreaEdges: readonly Edge[];
}>;

/** What is at the very top of a page under a floating header. */
function getStart(isUnderHeader: boolean, hasLargeTitle: boolean): 'picture' | 'title' | 'bar' {
  if (isUnderHeader) {
    return 'picture';
  }
  return hasLargeTitle ? 'title' : 'bar';
}

/**
 * Who keeps the content clear of the edges. The screen itself insets what does not scroll.
 * Scrolling content gets the bottom inset inside, so it passes under a tab bar and still ends
 * above it. With Liquid Glass the header floats over scrolling content, which then starts below it.
 */
export function useScreen({
  preset,
  hasHeader,
  hasFooter,
  isUnderHeader,
  hasLargeTitle,
  safeAreaEdges,
}: Params) {
  const safeArea = useSafeAreaInsets();
  const isGlass = useGlassSurface();
  const [headerHeight, setHeaderHeight] = useState(HEADER_MIN_HEIGHT);

  const [footerSize, setFooterSize] = useState<ScreenFooterSize>({ main: 0, below: 0 });

  const scrollY = useSharedValue(0);
  const titleHeight = useSharedValue(0);
  const largeTitle = useMemo(() => ({ scrollY, height: titleHeight }), [scrollY, titleHeight]);
  const onScroll = useAnimatedScrollHandler(({ contentOffset }) => {
    scrollY.set(contentOffset.y);
  });
  const largeTitleStyle = useAnimatedStyle(() => ({
    opacity: interpolate(
      scrollY.value,
      largeTitleRange(titleHeight.value),
      [1, 0],
      Extrapolation.CLAMP,
    ),
  }));

  const isScrolling = preset === 'scroll';
  const isHeaderFloating = hasHeader && isScrolling && (isGlass || isUnderHeader || hasLargeTitle);
  const safeTop = safeAreaEdges.includes('top') ? safeArea.top : 0;
  const floatingTop = {
    picture: 0,
    // The bar is empty until the title has gone, so the title takes its place.
    title: safeTop,
    bar: safeTop + headerHeight,
  };
  const start = getStart(isUnderHeader, hasLargeTitle);
  const top = isHeaderFloating ? floatingTop[start] : 0;
  const bottom = safeAreaEdges.includes('bottom') ? safeArea.bottom : 0;

  const hasGroundAtOnce = start === 'bar';
  const groundEnd = safeTop + headerHeight;
  const headerGroundStyle = useAnimatedStyle(() => {
    if (hasGroundAtOnce) {
      return { opacity: 1 };
    }
    const range = hasLargeTitle ? largeTitleRange(titleHeight.value) : [0, groundEnd];
    return { opacity: interpolate(scrollY.value, range, [0, 1], Extrapolation.CLAMP) };
  });

  return {
    headerGroundStyle,
    largeTitle,
    largeTitleStyle,
    onScroll,
    onLargeTitleLayout: ({ nativeEvent }: LayoutChangeEvent) => {
      titleHeight.set(nativeEvent.layout.height);
    },
    isHeaderFloating,
    headerHeight,
    onHeaderLayout: ({ nativeEvent }: LayoutChangeEvent) => {
      setHeaderHeight(nativeEvent.layout.height);
    },
    edges: safeAreaEdges.filter(
      (edge) => edge !== 'bottom' && !(edge === 'top' && isHeaderFloating),
    ),
    insets: { top, bottom: isScrolling && !hasFooter ? bottom : 0, safeTop },
    footer: {
      size: footerSize,
      insetBottom: bottom,
      onSizeChange: (size: Partial<ScreenFooterSize>) => {
        setFooterSize((current) => ({ ...current, ...size }));
      },
    },
    // From JS, because the native view knows nothing about the floating tab bar of Android.
    fixedBottom: preset === 'fixed' ? bottom : 0,
    // iOS adds the safe area to the indicator by itself, but knows nothing about our header.
    indicatorInsets: { top: isHeaderFloating ? headerHeight : 0 },
  };
}
