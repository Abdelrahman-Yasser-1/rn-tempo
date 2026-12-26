import { BackHandler, Modal, Platform } from 'react-native';
import { FullWindowOverlay } from 'react-native-screens';

import type { LockCoverProps } from './types';

/**
 * Lies over the whole app, also over a dialog or a sheet that is open. Those are windows of their
 * own, so a view in the app would be behind them. The back button leaves the app.
 */
export function LockCover({ visible: isVisible, children }: LockCoverProps) {
  if (!isVisible) {
    return null;
  }
  if (Platform.OS === 'ios') {
    return (
      <FullWindowOverlay unstable_accessibilityContainerViewIsModal>{children}</FullWindowOverlay>
    );
  }
  return (
    <Modal
      visible
      animationType="none"
      statusBarTranslucent
      navigationBarTranslucent
      onRequestClose={() => {
        BackHandler.exitApp();
      }}
    >
      {children}
    </Modal>
  );
}
