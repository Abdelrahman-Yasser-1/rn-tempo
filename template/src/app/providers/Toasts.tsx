import { useKeyboardState } from 'react-native-keyboard-controller';

import { ToastHost } from '@shared/components';

/** The toasts of the app, above whatever is at the bottom of the screen. */
export function Toasts() {
  const keyboardHeight = useKeyboardState((state) => state.height);
  return <ToastHost keyboardHeight={keyboardHeight} />;
}
