import { BottomSheetFooter, BottomSheetScrollView, BottomSheetView } from '@gorhom/bottom-sheet';
import type { BottomSheetFooterProps } from '@gorhom/bottom-sheet';
import { useCallback } from 'react';
import { useTranslation } from 'react-i18next';

import { Box } from '@shared/components/Box';
import { Button } from '@shared/components/Button';
import { SheetHeader } from '@shared/components/SheetHeader';
import { SheetModal } from '@shared/components/SheetModal';

import { styles } from './styles';
import type { PickerSheetProps } from './types';
import { usePickerSheet } from './usePickerSheet';

/**
 * Bottom sheet shell of the date, time and month pickers: a title with a close button, the picker
 * as children and, when `onConfirm` is given, a Cancel / Confirm footer. Needs
 * `BottomSheetModalProvider`, which `AppProviders` mounts. Drive it with `visible`.
 */
export function PickerSheet({
  visible: isVisible,
  onClose,
  title,
  onConfirm,
  confirmDisabled: isConfirmDisabled = false,
  snapPoints,
  scrollable: isScrollable = false,
  children,
  testID,
}: PickerSheetProps) {
  const { t } = useTranslation();
  const { sheetRef, points, onDismiss, onDismissPress, onConfirmPress } = usePickerSheet({
    visible: isVisible,
    onClose,
    onConfirm,
    snapPoints,
    scrollable: isScrollable,
  });
  const hasFooter = onConfirm !== undefined;

  // Memoized with stable deps only: gorhom remounts the footer whenever this function changes.
  const cancelTitle = t('dialog.cancel');
  const confirmTitle = t('dialog.confirm');
  const cancelTestID = testID ? `${testID}.cancel` : undefined;
  const confirmTestID = testID ? `${testID}.confirm` : undefined;
  const renderFooter = useCallback(
    (props: BottomSheetFooterProps) => (
      <BottomSheetFooter {...props}>
        <Box style={styles.footer}>
          <Box style={styles.footerButton}>
            <Button
              testID={cancelTestID}
              title={cancelTitle}
              variant="secondary"
              fullWidth
              onPress={onDismissPress}
            />
          </Box>
          <Box style={styles.footerButton}>
            <Button
              testID={confirmTestID}
              title={confirmTitle}
              disabled={isConfirmDisabled}
              fullWidth
              onPress={onConfirmPress}
            />
          </Box>
        </Box>
      </BottomSheetFooter>
    ),
    [
      cancelTestID,
      confirmTestID,
      cancelTitle,
      confirmTitle,
      isConfirmDisabled,
      onDismissPress,
      onConfirmPress,
    ],
  );

  const header = <SheetHeader testID={testID} title={title} onClose={onDismissPress} />;
  const contentStyle = [styles.content, hasFooter && styles.contentWithFooter];

  return (
    <SheetModal
      ref={sheetRef}
      snapPoints={points}
      enableDynamicSizing={points === undefined}
      enableContentPanningGesture={false}
      footerComponent={hasFooter ? renderFooter : undefined}
      onDismiss={onDismiss}
    >
      {isScrollable ? (
        <>
          {header}
          <BottomSheetScrollView testID={testID} contentContainerStyle={contentStyle}>
            {children}
          </BottomSheetScrollView>
        </>
      ) : (
        <BottomSheetView testID={testID}>
          {header}
          <Box style={contentStyle}>{children}</Box>
        </BottomSheetView>
      )}
    </SheetModal>
  );
}
