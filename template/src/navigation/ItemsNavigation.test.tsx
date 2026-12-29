import { NavigationIndependentTree } from '@react-navigation/native';
import { screen } from '@testing-library/react-native';

import { useAuthStore } from '@features/auth';
import { useNetworkStore } from '@services/network/network';
import { createUser } from '@test-utils/factories/user';
import { renderWithProviders } from '@test-utils/renderWithProviders';

import { linking } from './linking';
import { createRootNavigator } from './RootNavigator';

// Regression guard: the static API hands screens only `{ route }`, so a screen that reads
// `navigation` from props crashes on the first press. Fake-navigation unit tests cannot see that.
const Empty = () => null;
const Navigation = createRootNavigator({
  ForceUpdate: Empty,
  Maintenance: Empty,
  NotFound: Empty,
  DebugMenu: Empty,
  NetworkLog: Empty,
  // @tempo-feature:storybook:start
  ComponentList: Empty,
  ComponentPreview: Empty,
  // @tempo-feature:storybook:end
  WebView: Empty, // @tempo-feature:webview
  DynamicFormFlow: Empty, // @tempo-feature:dynamic-forms
});

describe('from Home to the items (real navigator)', () => {
  beforeEach(() => {
    useNetworkStore.setState({ isConnected: true, isInternetReachable: true });
    useAuthStore.setState({ status: 'signedIn', user: createUser(), pendingLink: null });
  });

  test('pressing Browse items on Home opens the items list', async () => {
    const { user } = await renderWithProviders(
      <NavigationIndependentTree>
        <Navigation linking={linking} />
      </NavigationIndependentTree>,
    );

    await user.press(await screen.findByRole('button', { name: 'Browse items' }));

    // eslint-disable-next-line rn-tempo/discouraged-syntax -- screen container has no role query
    expect(await screen.findByTestId('items-list-screen')).toBeOnTheScreen();
  });
});
