import { useState } from 'react';
import type { LayoutChangeEvent } from 'react-native';
import { useSafeAreaInsets, type Edge } from 'react-native-safe-area-context';

import { useGlassSurface } from '@shared/components/GlassSurface';
import { HEADER_MIN_HEIGHT } from '@shared/constants/touch';

import type { ScreenPreset } from './types';

type Params = Readonly<{
  preset: ScreenPreset;
  hasHeader: boolean;
  safeAreaEdges: readonly Edge[];
}>;

/**
 * Who keeps the content clear of the edges. The screen itself insets what does not scroll.
 * Scrolling content gets the bottom inset inside, so it passes under a tab bar and still ends
 * above it. With Liquid Glass the header floats over scrolling content, which then starts below it.
 */
export function useScreen({ preset, hasHeader, safeAreaEdges }: Params) {
  const safeArea = useSafeAreaInsets();
  const isGlass = useGlassSurface();
  const [headerHeight, setHeaderHeight] = useState(HEADER_MIN_HEIGHT);

  const isScrolling = preset === 'scroll';
  const isHeaderFloating = hasHeader && isScrolling && isGlass;
  const safeTop = safeAreaEdges.includes('top') ? safeArea.top : 0;
  const top = isHeaderFloating ? safeTop + headerHeight : 0;
  const bottom = isScrolling && safeAreaEdges.includes('bottom') ? safeArea.bottom : 0;

  return {
    isHeaderFloating,
    headerHeight,
    onHeaderLayout: ({ nativeEvent }: LayoutChangeEvent) => {
      setHeaderHeight(nativeEvent.layout.height);
    },
    edges: safeAreaEdges.filter(
      (edge) => !(edge === 'bottom' && preset !== 'fixed') && !(edge === 'top' && isHeaderFloating),
    ),
    insets: { top, bottom, safeTop },
    // iOS adds the safe area to the indicator by itself, but knows nothing about our header.
    indicatorInsets: { top: isHeaderFloating ? headerHeight : 0 },
  };
}
