import { NavigationContainer } from '@react-navigation/native';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, renderHook, userEvent } from '@testing-library/react-native';
import type { ReactElement, ReactNode } from 'react';
import { I18nextProvider } from 'react-i18next';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { UnistylesRuntime } from 'react-native-unistyles';

import { useAuthStore } from '@features/auth';
import { i18n, initI18nInstance } from '@services/i18n/i18n';
import type { Language } from '@services/i18n/languageManager';
import { initStorage } from '@services/storage/storage';

import { createUser } from './factories/user';

export type RenderWithProvidersOptions = {
  /** Initial navigation route; only meaningful when the UI contains a navigator. */
  route?: { name: string; params?: object };
  /** Starting theme. Under the Unistyles jest mock this is a no-op (mock resolves the first theme). */
  theme?: 'light' | 'dark';
  /** Seeds the auth store as signed in (with a factory user) or signed out. Defaults to untouched. */
  authenticated?: boolean;
  /** Starting language; defaults to `en`. */
  language?: Language;
};

/** Fresh client per test: no retries; infinite gcTime keeps data for assertions and schedules no gc timers. */
export function createTestQueryClient(): QueryClient {
  return new QueryClient({
    defaultOptions: {
      queries: { retry: false, gcTime: Infinity },
      // As in the app: a change without a connection fails instead of waiting.
      mutations: { retry: false, gcTime: Infinity, networkMode: 'always' },
    },
  });
}

async function createProviders(options: Readonly<RenderWithProvidersOptions>) {
  const queryClient = createTestQueryClient();
  await initStorage();
  await initI18nInstance(options.language ?? 'en');
  if (options.authenticated !== undefined) {
    useAuthStore.setState({
      status: options.authenticated ? 'signedIn' : 'signedOut',
      user: options.authenticated ? createUser() : null,
    });
  }
  if (options.theme) {
    UnistylesRuntime.setTheme(options.theme);
  }
  const initialState = options.route ? { routes: [options.route] } : undefined;

  function Wrapper({ children }: Readonly<{ children: ReactNode }>) {
    return (
      <GestureHandlerRootView>
        <QueryClientProvider client={queryClient}>
          <I18nextProvider i18n={i18n}>
            <NavigationContainer initialState={initialState}>{children}</NavigationContainer>
          </I18nextProvider>
        </QueryClientProvider>
      </GestureHandlerRootView>
    );
  }

  return { queryClient, Wrapper };
}

// #region render-with-providers
/** Renders `ui` inside the app providers and returns RNTL's result plus a `userEvent` instance. */
export async function renderWithProviders(
  ui: ReactElement,
  options: Readonly<RenderWithProvidersOptions> = {},
) {
  const { queryClient, Wrapper } = await createProviders(options);
  const result = await render(ui, { wrapper: Wrapper });
  return { ...result, queryClient, user: userEvent.setup() };
}
// #endregion render-with-providers

/** Renders `callback` as a hook inside the app providers and returns RNTL's result plus the query client. */
export async function renderHookWithProviders<Result>(
  callback: () => Result,
  options: Readonly<RenderWithProvidersOptions> = {},
) {
  const { queryClient, Wrapper } = await createProviders(options);
  const result = await renderHook(callback, { wrapper: Wrapper });
  return { ...result, queryClient };
}
