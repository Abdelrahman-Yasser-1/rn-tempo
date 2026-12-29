import type { BottomSheetModal } from '@gorhom/bottom-sheet';
import { useCallback, useMemo, useRef } from 'react';

import { useLatest, useSheetBackButton, useSheetVisibility } from '@shared/hooks';

import type { PickerSheetProps } from './types';

const SCROLLABLE_SNAP_POINTS = ['60%'];

/**
 * Presents or dismisses the modal as `visible` changes. `onConfirmPress` keeps one identity for
 * the sheet's whole life (it reads the newest `onConfirm` through a ref), so the memoized footer
 * is not remounted when the draft changes.
 */
export function usePickerSheet({
  visible: isVisible,
  onClose,
  onConfirm,
  snapPoints,
  scrollable: isScrollable = false,
}: Pick<PickerSheetProps, 'visible' | 'onClose' | 'onConfirm' | 'snapPoints' | 'scrollable'>) {
  const sheetRef = useRef<BottomSheetModal>(null);
  const latestConfirm = useLatest(onConfirm);
  const points = useMemo(() => {
    if (snapPoints) {
      return [...snapPoints];
    }
    return isScrollable ? SCROLLABLE_SNAP_POINTS : undefined;
  }, [snapPoints, isScrollable]);

  const onDismiss = useSheetVisibility(sheetRef, isVisible, onClose);

  useSheetBackButton(sheetRef, isVisible);

  const onDismissPress = useCallback(() => {
    sheetRef.current?.dismiss();
  }, []);

  const onConfirmPress = useCallback(() => {
    latestConfirm.current?.();
    sheetRef.current?.dismiss();
  }, [latestConfirm]);

  return { sheetRef, points, onDismiss, onDismissPress, onConfirmPress };
}
