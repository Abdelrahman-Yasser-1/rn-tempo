import type { ReactNode } from 'react';

// The views that know the styles of the app. The build changes imports of `react-native` in `src` only.
export { ScrollView as KeyboardAwareScrollView } from '../../node_modules/react-native-unistyles/lib/module/components/native/ScrollView';
export { View as KeyboardAvoidingView } from '../../node_modules/react-native-unistyles/lib/module/components/native/View';
export { View as KeyboardStickyView } from '../../node_modules/react-native-unistyles/lib/module/components/native/View';

/** The keyboard of a computer covers nothing. */
export function KeyboardProvider({ children }: Readonly<{ children: ReactNode }>) {
  return children;
}

export const KeyboardController = {
  dismiss: () => Promise.resolve(),
  setFocusTo: () => {},
  isVisible: () => false,
};
