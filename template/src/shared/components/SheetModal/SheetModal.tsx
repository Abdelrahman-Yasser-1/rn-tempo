import {
  BottomSheetBackdrop,
  BottomSheetModal,
  type BottomSheetBackdropProps,
} from '@gorhom/bottom-sheet';
import { useCallback } from 'react';
import { useTranslation } from 'react-i18next';
import { useUnistyles } from 'react-native-unistyles';

import { sheetInset } from '@theme/sheetSpace';

import { styles } from './styles';
import type { SheetModalProps } from './types';

const BACKDROP_OPACITY = 0.4;

/**
 * What every sheet is made of: a white card that floats over a dark page, away from the edges.
 * Screens use `BottomSheet`; this one is for the parts that need a list or a footer of their own.
 */
export function SheetModal({ children, ...rest }: SheetModalProps) {
  const { t } = useTranslation();
  const { rt } = useUnistyles();

  const renderBackdrop = useCallback(
    (props: BottomSheetBackdropProps) => (
      <BottomSheetBackdrop
        {...props}
        appearsOnIndex={0}
        disappearsOnIndex={-1}
        opacity={BACKDROP_OPACITY}
        accessibilityLabel={t('sheet.close')}
      />
    ),
    [t],
  );

  return (
    <BottomSheetModal
      // Android's screen reader would see the whole sheet as one thing.
      accessible={false}
      detached
      bottomInset={sheetInset(rt.insets.bottom)}
      backdropComponent={renderBackdrop}
      style={styles.frame}
      backgroundStyle={styles.background}
      handleIndicatorStyle={styles.handle}
      {...rest}
    >
      {children}
    </BottomSheetModal>
  );
}
