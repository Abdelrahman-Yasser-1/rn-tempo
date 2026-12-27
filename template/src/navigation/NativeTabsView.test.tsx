import type { ComponentProps, ReactNode } from 'react';
import type { Tabs } from 'react-native-screens';
import type * as Unistyles from 'react-native-unistyles';

import { renderWithProviders } from '@test-utils/renderWithProviders';
import { buildTypography, lightTheme } from '@theme/index';

import { NativeTabsView } from './NativeTabsView';

const mockScreen = jest.fn();

jest.mock('react-native-screens', () => ({
  ...jest.requireActual<object>('react-native-screens'),
  Tabs: {
    Host: ({ children }: Readonly<{ children: ReactNode }>) => children,
    Screen: (props: object) => {
      mockScreen(props);
      return null;
    },
  },
}));

// `import *` gives a copy, and the component would not see the spy.
const unistyles = jest.requireMock<typeof Unistyles>('react-native-unistyles');

type ScreenProps = ComponentProps<typeof Tabs.Screen>;

const labelSizeWith = async (userScale: number) => {
  mockScreen.mockClear();
  jest.spyOn(unistyles, 'useUnistyles').mockReturnValue({
    theme: { ...lightTheme, typography: buildTypography(userScale) },
  } as ReturnType<typeof Unistyles.useUnistyles>);
  await renderWithProviders(
    <NativeTabsView
      state={{
        index: 0,
        key: 'tabs',
        routes: [{ key: 'home', name: 'Home' }],
        routeNames: ['Home'],
        history: [],
        preloadedRouteKeys: [],
        type: 'tab',
        stale: false,
      }}
      navigation={{ emit: jest.fn(), dispatch: jest.fn() } as never}
      descriptors={{ home: { options: { title: 'Home' }, render: () => null } } as never}
    />,
  );
  const [props] = mockScreen.mock.lastCall as [ScreenProps];
  return props.ios?.standardAppearance?.stacked?.normal?.tabBarItemTitleFontSize;
};

afterEach(() => {
  jest.restoreAllMocks();
});

describe('NativeTabsView', () => {
  it('AC-14: keeps the size of the labels, because the bar of the system cannot grow', async () => {
    const usual = await labelSizeWith(1);
    expect(usual).toBe(buildTypography(1).caption.fontSize);
    expect(await labelSizeWith(1.3)).toBe(usual);
  });
});
