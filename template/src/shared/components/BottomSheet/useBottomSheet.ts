import type { BottomSheetModal } from '@gorhom/bottom-sheet';
import { useCallback, useMemo, useRef, useState } from 'react';
import type { LayoutChangeEvent } from 'react-native';

import { useSheetBackButton, useSheetVisibility } from '@shared/hooks';

import type { BottomSheetProps } from './types';

/** Presents or dismisses the modal as `visible` changes and exposes a stable snap point list and the pinned footer's height. */
export function useBottomSheet({
  visible: isVisible,
  onClose,
  snapPoints,
}: Pick<BottomSheetProps, 'visible' | 'onClose' | 'snapPoints'>) {
  const sheetRef = useRef<BottomSheetModal>(null);
  const [footerHeight, setFooterHeight] = useState(0);
  const points = useMemo(() => (snapPoints ? [...snapPoints] : undefined), [snapPoints]);

  const onDismiss = useSheetVisibility(sheetRef, isVisible, onClose);

  useSheetBackButton(sheetRef, isVisible);

  const onDismissPress = () => {
    sheetRef.current?.dismiss();
  };

  // The pinned footer floats over the sheet, so its height is reserved at the end of the content.
  const onFooterLayout = useCallback((event: LayoutChangeEvent) => {
    setFooterHeight(event.nativeEvent.layout.height);
  }, []);

  return { sheetRef, points, footerHeight, onFooterLayout, onDismiss, onDismissPress };
}
