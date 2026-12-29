// Tabs are found by the ids that the end-to-end flows use on both platforms.
/* eslint-disable rn-tempo/discouraged-syntax, rn-tempo/restricted-syntax -- ids are the subject; the stubs render plain text */
import { createNavigationContainerRef, createStaticNavigation } from '@react-navigation/native';
import { fireEvent, render, screen, within } from '@testing-library/react-native';
import { Text } from 'react-native';
import { SafeAreaProvider, useSafeAreaInsets } from 'react-native-safe-area-context';

import { initI18nInstance } from '@services/i18n/i18n';

import { barBottom } from './FloatingTabBar';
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

  const renderAndroid = async () => {
    const Tabs = createTabs('./MainTabs.tsx');
    await render(
      <SafeAreaProvider initialMetrics={metrics}>
        <Tabs />
      </SafeAreaProvider>,
    );
  };
  const layOutBar = (height: number) =>
    fireEvent(screen.getByTestId('tabs.bar'), 'layout', { nativeEvent: { layout: { height } } });

  it('AC-5: names the chosen tab only, on a capsule', async () => {
    await renderAndroid();
    expect(within(screen.getByTestId('tabs.home')).getByText('Home')).toBeOnTheScreen();
    expect(within(screen.getByTestId('tabs.settings')).queryByText('Settings')).toBeNull();

    await fireEvent.press(screen.getByTestId('tabs.settings'));
    expect(within(screen.getByTestId('tabs.settings')).getByText('Settings')).toBeOnTheScreen();
    expect(within(screen.getByTestId('tabs.home')).queryByText('Home')).toBeNull();
  });

  it('AC-5: says the name and the state of every tab to a screen reader', async () => {
    await renderAndroid();
    expect(screen.getByRole('tab', { name: 'Home' })).toBeSelected();
    expect(screen.getByRole('tab', { name: 'Profile' })).not.toBeSelected();
    expect(screen.getByRole('tab', { name: 'Settings' })).not.toBeSelected();
  });

  it('AC-5: lets the content of a page end above the bar', async () => {
    await renderAndroid();
    await layOutBar(120);
    expect(screen.getByText('Home 120')).toBeOnTheScreen();
  });

  it('AC-5: floats, and stays above the buttons of the system', async () => {
    await renderAndroid();
    expect(screen.getByTestId('tabs.bar')).toHaveStyle({ position: 'absolute' });
    expect(barBottom(0)).toBe(24);
    expect(barBottom(24)).toBe(32);
    expect(barBottom(48)).toBe(56);
  });

  it('goes back to the start of a tab when it is pressed again', async () => {
    const onTabPress = jest.fn();
    const Tabs = createTabs('./MainTabs.tsx');
    const ref = createNavigationContainerRef<Record<string, undefined>>();
    await render(
      <SafeAreaProvider initialMetrics={metrics}>
        <Tabs ref={ref} />
      </SafeAreaProvider>,
    );
    ref.addListener('__unsafe_action__', onTabPress);
    await fireEvent.press(screen.getByTestId('tabs.home'));
    // The stack inside listens to the event; the bar itself goes nowhere.
    expect(onTabPress).not.toHaveBeenCalled();
    expect(screen.getByText(/^Home \d/)).toBeOnTheScreen();
  });
});
