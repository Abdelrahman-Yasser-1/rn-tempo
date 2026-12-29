import { useCallback, useEffect, useRef, type RefObject } from 'react';

type Sheet = Readonly<{ present: () => void; dismiss: () => void }>;

/**
 * Opens and closes a gorhom sheet as `isVisible` changes. Give the function it returns to the
 * sheet's `onDismiss`: it calls `onClose` and remembers that the sheet has gone by itself (the close
 * button, a swipe, the page behind it, the back button).
 *
 * Dismissing a sheet that is not there leaves gorhom in its DISMISSING state, and the next
 * `present()` then never shows it. So it is dismissed once, and only after it was presented.
 */
export function useSheetVisibility(
  sheetRef: RefObject<Sheet | null>,
  isVisible: boolean,
  onClose: () => void,
): () => void {
  const isPresentedRef = useRef(false);
  useEffect(() => {
    if (isVisible) {
      isPresentedRef.current = true;
      sheetRef.current?.present();
    } else if (isPresentedRef.current) {
      isPresentedRef.current = false;
      sheetRef.current?.dismiss();
    }
  }, [sheetRef, isVisible]);

  return useCallback(() => {
    isPresentedRef.current = false;
    onClose();
  }, [onClose]);
}
