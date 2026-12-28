import { useEffect, type RefObject } from 'react';
import { BackHandler } from 'react-native';

type Sheet = Readonly<{ dismiss: () => void }>;

/**
 * The back button of Android closes an open sheet, not the page behind it. It listens only while the
 * sheet is open, so the newest sheet is asked first and the page after the last one. No-op on iOS.
 */
export function useSheetBackButton(sheetRef: RefObject<Sheet | null>, isOpen: boolean): void {
  useEffect(() => {
    if (!isOpen) {
      return;
    }
    const subscription = BackHandler.addEventListener('hardwareBackPress', () => {
      sheetRef.current?.dismiss();
      return true;
    });
    return () => {
      subscription.remove();
    };
  }, [sheetRef, isOpen]);
}
