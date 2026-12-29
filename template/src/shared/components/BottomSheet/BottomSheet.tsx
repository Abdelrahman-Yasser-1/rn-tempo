import { BottomSheetFooter, BottomSheetView } from '@gorhom/bottom-sheet';
import type { BottomSheetFooterProps } from '@gorhom/bottom-sheet';
import { useCallback } from 'react';

import { Box } from '@shared/components/Box';
import { SheetHeader } from '@shared/components/SheetHeader';
import { SheetModal } from '@shared/components/SheetModal';

import { styles } from './styles';
import type { BottomSheetProps } from './types';
import { useBottomSheet } from './useBottomSheet';

/**
 * Themed bottom sheet (gorhom modal). Needs `BottomSheetModalProvider`, which `AppProviders`
 * mounts. Drive it with `visible`; `onClose` fires on every dismissal so state stays in sync.
 * The optional `title` renders a header with a close button, and `footer` stays pinned under
 * the content (e.g. confirm and cancel buttons).
 */
export function BottomSheet({
  visible: isVisible,
  onClose,
  title,
  footer,
  snapPoints,
  children,
  testID,
}: BottomSheetProps) {
  const { sheetRef, points, footerHeight, onFooterLayout, onDismiss, onDismissPress } =
    useBottomSheet({
      visible: isVisible,
      onClose,
      snapPoints,
    });

  // gorhom pins the footer to the sheet's bottom edge while the content scrolls. It re-mounts when
  // `footer` changes identity, which is cheap for a row of buttons.
  const renderFooter = useCallback(
    (props: BottomSheetFooterProps) =>
      footer === undefined ? null : (
        <BottomSheetFooter {...props}>
          <Box
            testID={testID ? `${testID}.footer` : undefined}
            style={styles.footer}
            onLayout={onFooterLayout}
          >
            {footer}
          </Box>
        </BottomSheetFooter>
      ),
    [footer, testID, onFooterLayout],
  );

  return (
    <SheetModal
      ref={sheetRef}
      snapPoints={points}
      enableDynamicSizing={points === undefined}
      footerComponent={footer === undefined ? undefined : renderFooter}
      onDismiss={onDismiss}
    >
      <BottomSheetView testID={testID}>
        {title !== undefined && (
          <SheetHeader testID={testID} title={title} onClose={onDismissPress} />
        )}
        {/* The footer floats over the sheet, so the content reserves its height at the bottom. */}
        <Box
          testID={testID ? `${testID}.content` : undefined}
          style={[styles.content, footerHeight > 0 && { paddingBottom: footerHeight }]}
        >
          {children}
        </Box>
      </BottomSheetView>
    </SheetModal>
  );
}
