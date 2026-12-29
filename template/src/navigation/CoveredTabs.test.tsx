import {
  createNavigationContainerRef,
  createStaticNavigation,
  type ParamListBase,
} from '@react-navigation/native';
import { createNativeStackNavigator } from '@react-navigation/native-stack';
import { act, render, screen } from '@testing-library/react-native';

import { useReportTabBar, useTabBarRoom } from '@services/toast/tabBarRoom';
import { Text } from '@shared/components';

import { RootScreenLayout } from './RootScreenLayout';

function Tabs() {
  useReportTabBar(83);
  return null;
}

function Room() {
  return <Text>{String(useTabBarRoom())}</Text>;
}

const Navigation = createStaticNavigation(
  createNativeStackNavigator({
    screenLayout: RootScreenLayout,
    screens: { Main: Tabs, Theme: () => null },
  }),
);

test('AC-5: messages keep room for the tab bar only where the bar is', async () => {
  const ref = createNavigationContainerRef<ParamListBase>();
  await render(
    <>
      <Navigation ref={ref} />
      <Room />
    </>,
  );
  expect(screen.getByText('83')).toBeOnTheScreen();

  await act(() => {
    ref.navigate('Theme');
  });
  expect(screen.getByText('0')).toBeOnTheScreen();

  await act(() => {
    ref.goBack();
  });
  expect(screen.getByText('83')).toBeOnTheScreen();
});
