import { fireEvent, render, screen } from '@testing-library/react-native';
import {
  SafeAreaInsetsContext,
  useSafeAreaInsets,
  type EdgeInsets,
} from 'react-native-safe-area-context';
import type { TestInstance } from 'test-renderer';

import { Text } from '@shared/components';

import { RootScreenLayout } from './RootScreenLayout';

// The real library: its native view reports what it measured with `onInsetsChange`.
jest.mock('react-native-safe-area-context', () =>
  jest.requireActual<object>('react-native-safe-area-context'),
);

const NAVIGATION = { canGoBack: () => true, goBack: jest.fn() };
const WINDOW: EdgeInsets = { top: 62, bottom: 34, left: 0, right: 0 };

function TopInset() {
  return <Text>{`top ${String(useSafeAreaInsets().top)}`}</Text>;
}

describe('RootScreenLayout', () => {
  test('AC-14: a sheet leaves no room for the status bar it does not touch', async () => {
    const { container } = await render(
      <SafeAreaInsetsContext value={WINDOW}>
        <RootScreenLayout route={{ key: 'form', name: 'Form' }} navigation={NAVIGATION}>
          <TopInset />
        </RootScreenLayout>
      </SafeAreaInsetsContext>,
    );
    expect(screen.getByText('top 62')).toBeOnTheScreen();

    await fireEvent(container.children[0] as TestInstance, 'insetsChange', {
      nativeEvent: {
        insets: { ...WINDOW, top: 0 },
        frame: { x: 0, y: 0, width: 402, height: 812 },
      },
    });

    expect(screen.getByText('top 0')).toBeOnTheScreen();
  });
});
