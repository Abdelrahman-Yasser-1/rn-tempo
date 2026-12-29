/* eslint-disable rn-tempo/restricted-syntax -- test double screens render plain RN Text */
import { act, render, screen, waitFor } from '@testing-library/react-native';
import type { ComponentType } from 'react';
import { Linking, Text } from 'react-native';

import { ENV } from '@config/env';
import { useAuthStore } from '@features/auth';
import { initI18nInstance } from '@services/i18n/i18n';
import { createUser } from '@test-utils/factories/user';

import { linking, resumePendingLink, startPendingLinkResume } from './linking';
import { navigationRef } from './navigationRef';
import { createRootNavigator } from './RootNavigator';

// The scheme is renamed per project, so tests read it from the env instead of hard-coding it.
const SCHEME = `${ENV.DEEP_LINK_SCHEME}://`;

function Fixed({ label }: Readonly<{ label: string }>) {
  return <Text>{`screen:${label}`}</Text>;
}

// Real auth screens need app providers; this suite only checks routing, so they become named stubs.
jest.mock('@features/onboarding', () => ({
  OnboardingScreen: () => null,
  useShouldShowOnboarding: () => false,
}));
jest.mock('@features/auth', () => {
  const actual = jest.requireActual<Record<string, unknown>>('@features/auth');
  const { Text: MockText } = jest.requireActual<{ Text: typeof Text }>('react-native');
  const stub = (label: string) => () => <MockText>{`screen:${label}`}</MockText>;
  return {
    ...actual,
    LoginScreen: stub('Login'),
    RegisterScreen: stub('Register'),
    ForgotPasswordScreen: stub('ForgotPassword'),
    OtpScreen: stub('Otp'),
    ResetPasswordScreen: stub('ResetPassword'),
  };
});

// Real tab screens need app providers; they become stubs that name their route.
jest.mock('@features/account', () => {
  const { Text: MockText } = jest.requireActual<{ Text: ComponentType<{ children: string }> }>(
    'react-native',
  );
  return {
    ChangePasswordScreen: () => <MockText>{'screen:ChangePassword'}</MockText>,
    DeleteAccountScreen: () => <MockText>{'screen:DeleteAccount'}</MockText>,
  };
});
jest.mock('@features/home', () => {
  const { Text: MockText } = jest.requireActual<{ Text: ComponentType<{ children: string }> }>(
    'react-native',
  );
  return {
    HomeScreen: () => <MockText>{'screen:Home'}</MockText>,
  };
});
// @tempo-feature:samples:start
jest.mock('@features/items', () => {
  const { Text: MockText } = jest.requireActual<{ Text: ComponentType<{ children: string }> }>(
    'react-native',
  );
  const { useRoute: useMockRoute } = jest.requireActual<{ useRoute: () => { name: string } }>(
    '@react-navigation/native',
  );
  const Named = () => <MockText>{`screen:${useMockRoute().name}`}</MockText>;
  return {
    ItemsListScreen: Named,
    ItemDetailsScreen: Named,
    ItemEditScreen: Named,
    ItemCreateScreen: Named,
  };
});
// @tempo-feature:samples:end
// @tempo-feature:cms:start
jest.mock('@features/whats-new', () => {
  const { Text: MockText } = jest.requireActual<{ Text: ComponentType<{ children: string }> }>(
    'react-native',
  );
  return {
    WhatsNewEntry: () => null,
    WhatsNewScreen: () => <MockText>{'screen:WhatsNew'}</MockText>,
  };
});
// @tempo-feature:cms:end
jest.mock('@features/profile', () => {
  const { Text: MockText } = jest.requireActual<{ Text: ComponentType<{ children: string }> }>(
    'react-native',
  );
  return {
    ProfileScreen: () => <MockText>{'screen:Profile'}</MockText>,
    EditProfileScreen: () => <MockText>{'screen:EditProfile'}</MockText>,
  };
});
jest.mock('@features/settings', () => {
  const { Text: MockText } = jest.requireActual<{ Text: ComponentType<{ children: string }> }>(
    'react-native',
  );
  return {
    SettingsScreen: () => <MockText>{'screen:Settings'}</MockText>,
    LanguageScreen: () => <MockText>{'screen:Language'}</MockText>,
    ThemeScreen: () => <MockText>{'screen:Theme'}</MockText>,
    // @tempo-feature:app-icons:start
    AppIconScreen: () => <MockText>{'screen:AppIcon'}</MockText>,
    // @tempo-feature:app-icons:end
    TextSizeScreen: () => <MockText>{'screen:TextSize'}</MockText>,
    AboutScreen: () => <MockText>{'screen:About'}</MockText>,
  };
});

const Navigation = createRootNavigator({
  ForceUpdate: () => <Fixed label="ForceUpdate" />,
  Maintenance: () => <Fixed label="Maintenance" />,
  NotFound: () => <Fixed label="NotFound" />,
  DebugMenu: () => <Fixed label="DebugMenu" />,
  NetworkLog: () => <Fixed label="NetworkLog" />,
  // @tempo-feature:storybook:start
  ComponentList: () => <Fixed label="ComponentList" />,
  ComponentPreview: () => <Fixed label="ComponentPreview" />,
  // @tempo-feature:storybook:end
  WebView: () => <Fixed label="WebView" />, // @tempo-feature:webview
  DynamicFormFlow: () => <Fixed label="DynamicFormFlow" />, // @tempo-feature:dynamic-forms
});

const initialUrl = jest.spyOn(Linking, 'getInitialURL');

beforeAll(async () => {
  await initI18nInstance('en');
});

beforeEach(() => {
  initialUrl.mockResolvedValue(null);
  useAuthStore.setState({ status: 'signedOut', user: null, pendingLink: null });
});

afterAll(() => {
  jest.restoreAllMocks();
});

describe('RootNavigator', () => {
  test('AC-9: signed out lands on Login', async () => {
    await render(<Navigation linking={linking} />);

    expect(await screen.findByText('screen:Login')).toBeOnTheScreen();
  });

  test('AC-9: signed in lands on the Home tab', async () => {
    useAuthStore.setState({ status: 'signedIn', user: createUser() });

    await render(<Navigation linking={linking} />);

    expect(await screen.findByText('screen:Home')).toBeOnTheScreen();
  });

  test('AC-9: a protected link while signed out opens Login, then Settings after sign-in', async () => {
    initialUrl.mockResolvedValue(`${SCHEME}settings`);
    const stop = startPendingLinkResume();

    await render(<Navigation linking={linking} />);
    expect(await screen.findByText('screen:Login')).toBeOnTheScreen();
    expect(useAuthStore.getState().pendingLink).toBe(`${SCHEME}settings`);

    await act(async () => {
      await useAuthStore.getState().signIn({ accessToken: 'a', refreshToken: 'r' }, createUser());
    });

    await waitFor(() => {
      expect(screen.getByText('screen:Settings')).toBeOnTheScreen();
    });
    expect(useAuthStore.getState().pendingLink).toBeNull();
    stop();
  });

  test.each([
    [`${SCHEME}settings`, 'screen:Settings'],
    [`${SCHEME}settings/theme`, 'screen:Theme'],
    // @tempo-feature:app-icons:start
    [`${SCHEME}settings/app-icon`, 'screen:AppIcon'],
    // @tempo-feature:app-icons:end
    [`${SCHEME}settings/text-size`, 'screen:TextSize'],
    [`${SCHEME}settings/change-password`, 'screen:ChangePassword'],
    [`${SCHEME}settings/delete-account`, 'screen:DeleteAccount'],
    [`${SCHEME}profile/edit`, 'screen:EditProfile'],
    [`${SCHEME}items/42`, 'screen:ItemDetails'], // @tempo-feature:samples
    [`${SCHEME}whats-new`, 'screen:WhatsNew'], // @tempo-feature:cms
    [`${SCHEME}debug`, 'screen:DebugMenu'],
    // @tempo-feature:storybook:start
    [`${SCHEME}debug/components`, 'screen:ComponentList'],
    [`${SCHEME}debug/components/preview?path=a`, 'screen:ComponentPreview'],
    // @tempo-feature:storybook:end
    [`${SCHEME}definitely/not/a/route`, 'screen:NotFound'],
  ])('AC-9: signed in, %s opens %s', async (url, expected) => {
    useAuthStore.setState({ status: 'signedIn', user: createUser() });
    initialUrl.mockResolvedValue(url);

    await render(<Navigation linking={linking} />);

    expect(await screen.findByText(expected)).toBeOnTheScreen();
  });
});

/** The screens on top of each other, the lowest first. A tab is named by its page. */
function openScreens(): string[] {
  const routes = navigationRef.getRootState()?.routes ?? [];
  return routes.map(({ name, state }) => {
    if (name !== 'Main') {
      return name;
    }
    const tabs = state?.routes ?? [];
    return `Main:${tabs[state?.index ?? 0]?.name ?? ''}`;
  });
}

describe('screens over the tabs', () => {
  const open = async (url: string | null) => {
    initialUrl.mockResolvedValue(url === null ? null : `${SCHEME}${url}`);
    await render(<Navigation linking={linking} ref={navigationRef} />);
  };

  beforeEach(() => {
    useAuthStore.setState({ status: 'signedIn', user: createUser() });
  });

  test.each([
    ['settings/theme', 'screen:Theme', ['Main:SettingsTab', 'Theme']],
    ['profile/edit', 'screen:EditProfile', ['Main:ProfileTab', 'EditProfile']],
    ['items/42', 'screen:ItemDetails', ['Main:HomeTab', 'ItemDetails']], // @tempo-feature:samples
    ['settings', 'screen:Settings', ['Main:SettingsTab']],
    ['debug', 'screen:DebugMenu', ['DebugMenu']],
    ['no/such/page', 'screen:NotFound', ['NotFound']],
  ])('AC-3: a link to %s that starts the app has its tab below it', async (url, text, expected) => {
    await open(url);

    expect(await screen.findByText(text)).toBeOnTheScreen();
    expect(openScreens()).toEqual(expected);
  });

  test('AC-2: going back shows the tab again', async () => {
    await open('settings/theme');
    await screen.findByText('screen:Theme');

    await act(() => {
      navigationRef.goBack();
    });

    expect(openScreens()).toEqual(['Main:SettingsTab']);
  });

  test('AC-3: a link into the running app opens above what is on the screen', async () => {
    await open(null);
    await screen.findByText('screen:Home');

    useAuthStore.setState({ pendingLink: `${SCHEME}settings/theme` });
    await act(() => {
      resumePendingLink();
    });

    expect(await screen.findByText('screen:Theme')).toBeOnTheScreen();
    expect(openScreens()).toEqual(['Main:HomeTab', 'Theme']);
  });

  test('AC-3: a link to a tab closes what is above the tabs', async () => {
    await open('profile/edit');
    await screen.findByText('screen:EditProfile');

    useAuthStore.setState({ pendingLink: `${SCHEME}settings` });
    await act(() => {
      resumePendingLink();
    });

    expect(await screen.findByText('screen:Settings')).toBeOnTheScreen();
    expect(openScreens()).toEqual(['Main:SettingsTab']);
  });

  test('AC-4: no opened screen stays after signing out', async () => {
    await open('settings/change-password');
    await screen.findByText('screen:ChangePassword');

    await act(() => {
      useAuthStore.setState({ status: 'signedOut', user: null });
    });

    expect(await screen.findByText('screen:Login')).toBeOnTheScreen();
    expect(openScreens()).toEqual(['Auth']);
  });
});
