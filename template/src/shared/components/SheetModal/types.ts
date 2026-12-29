import type { BottomSheetModal, BottomSheetModalProps } from '@gorhom/bottom-sheet';
import type { RefObject } from 'react';

/** The look belongs to the component; the rest is what `BottomSheetModal` takes. */
export type SheetModalProps = Readonly<
  Omit<
    BottomSheetModalProps,
    | 'accessible'
    | 'backdropComponent'
    | 'backgroundStyle'
    | 'bottomInset'
    | 'detached'
    | 'handleIndicatorStyle'
    | 'style'
  > & { ref: RefObject<BottomSheetModal | null> }
>;
