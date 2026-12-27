// Tabs are found by the ids that the end-to-end flows use on both platforms.
/* eslint-disable rn-tempo/discouraged-syntax, rn-tempo/restricted-syntax -- ids are the subject; the stubs render plain text */
import { createStaticNavigation } from '@react-navigation/native';
import { fireEvent, render, screen, within } from '@testing-library/react-native';
import { Text } from 'react-native';
import { SafeAreaProvider, useSafeAreaInsets } from 'react-native-safe-area-context';

import { initI18nInstance } from '@services/i18n/i18n';

import type { createMainTabs } from './MainTabs';

type MainTabsModule = Readonly<{ createMainTabs: typeof createMainTabs }>;

function MockScreen({ name }: Readonly<{ name: string }>) {
  const insets = useSafeAreaInsets();
  return <Text>{`${name} ${String(insets.bottom)}`}</Text>;
}

jest.mock('./stacks', () => {
  const stack = (name: string) => () => () => <MockScreen name={name} />;
  return {
    createHomeStack: stack('Home'),
    createProfileStack: stack('Profile'),
    createSettingsStack: stack('Settings'),
  };
});

const metrics = {
  insets: { top: 50, bottom: 34, left: 0, right: 0 },
  frame: { x: 0, y: 0, width: 390, height: 844 },
};

// Jest picks the iOS file for './MainTabs', so the files are named in full.
const createTabs = (file: string) =>
  createStaticNavigation(jest.requireActual<MainTabsModule>(file).createMainTabs());

describe('MainTabs', () => {
  beforeAll(async () => {
    await initI18nInstance('en');
  });

  it.each(['./MainTabs.tsx', './MainTabs.ios.tsx'])(
    'opens the tabs of %s by their ids',
    async (file) => {
      const { createMainTabs } = jest.requireActual<MainTabsModule>(file);
      const Tabs = createStaticNavigation(createMainTabs());
      await render(
        <SafeAreaProvider initialMetrics={metrics}>
          <Tabs />
        </SafeAreaProvider>,
      );
      expect(screen.getByText(/^Home \d/)).toBeOnTheScreen();
      expect(screen.queryByText(/^Settings \d/)).not.toBeOnTheScreen();
    },
  );

  it('opens a tab when it is pressed', async () => {
    const Tabs = createTabs('./MainTabs.tsx');
    await render(
      <SafeAreaProvider initialMetrics={metrics}>
        <Tabs />
      </SafeAreaProvider>,
    );
    await fireEvent.press(screen.getByTestId('tabs.settings'));
    expect(await screen.findByText(/^Settings \d/)).toBeOnTheScreen();
  });

  it('AC-8: has a pill behind the icon of the chosen tab only', async () => {
    const Tabs = createTabs('./MainTabs.tsx');
    await render(
      <SafeAreaProvider initialMetrics={metrics}>
        <Tabs />
      </SafeAreaProvider>,
    );
    // The library draws the icon of both states on top of each other, and shows one of them.
    const pillOf = (tab: string) => within(screen.getByTestId(tab)).getByTestId('tabs.pill').parent;
    expect(pillOf('tabs.home')).toHaveStyle({ opacity: 1 });
    expect(pillOf('tabs.settings')).toHaveStyle({ opacity: 0 });
  });

  it('AC-8: is as high as the bar of Material, above the edge of the screen', async () => {
    const Tabs = createTabs('./MainTabs.tsx');
    await render(
      <SafeAreaProvider initialMetrics={metrics}>
        <Tabs />
      </SafeAreaProvider>,
    );
    const [list] = screen.container.queryAll(({ props }) => props.role === 'tablist');
    expect(list?.parent).toHaveStyle({ height: 64 + 34, paddingBottom: 34 });
  });
});
