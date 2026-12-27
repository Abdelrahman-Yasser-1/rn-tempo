import { SafeAreaProvider } from 'react-native-safe-area-context';

import { ScreenErrorLayout, type ScreenErrorLayoutProps } from './ScreenErrorLayout';

/**
 * Around every screen of the root navigator. An iPhone shows some of them as a sheet, which starts
 * below the status bar. Each screen measures its own safe area, so a sheet leaves no room for it.
 */
export function RootScreenLayout(props: ScreenErrorLayoutProps) {
  return (
    <SafeAreaProvider>
      <ScreenErrorLayout {...props} />
    </SafeAreaProvider>
  );
}
