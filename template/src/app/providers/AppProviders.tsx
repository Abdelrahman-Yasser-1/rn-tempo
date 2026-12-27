import { BottomSheetModalProvider } from '@gorhom/bottom-sheet';
import { QueryClientProvider } from '@tanstack/react-query';
import type { ReactNode } from 'react';
import { I18nextProvider } from 'react-i18next';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { KeyboardProvider } from 'react-native-keyboard-controller';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import { isProd } from '@config/env';
import { FrameRateMonitor } from '@features/debug';
import { queryClient } from '@services/http/queryClient';
import { i18n } from '@services/i18n/i18n';
import { ErrorBoundary } from '@shared/components';

import { styles } from './styles';
import { Toasts } from './Toasts';

type Props = { children: ReactNode };

/**
 * Provider order, outermost first (task 3.12): gesture root, safe area, keyboard, query client, i18n, error
 * boundary, bottom sheets, the app content (which owns the NavigationContainer), then the toast host. The
 * frame rate comes last, so sheets do not cover it.
 */
export function AppProviders({ children }: Readonly<Props>) {
  return (
    <GestureHandlerRootView style={styles.root}>
      <SafeAreaProvider>
        <KeyboardProvider>
          <QueryClientProvider client={queryClient}>
            <I18nextProvider i18n={i18n}>
              <ErrorBoundary>
                <BottomSheetModalProvider>
                  {children}
                  <Toasts />
                </BottomSheetModalProvider>
                {isProd ? null : <FrameRateMonitor />}
              </ErrorBoundary>
            </I18nextProvider>
          </QueryClientProvider>
        </KeyboardProvider>
      </SafeAreaProvider>
    </GestureHandlerRootView>
  );
}
