import {
  BottomTabBarHeightCallbackContext,
  type BottomTabBarProps,
} from '@react-navigation/bottom-tabs';
import { CommonActions } from '@react-navigation/native';
import { use } from 'react';
import { View } from 'react-native';
import Animated from 'react-native-reanimated';
import { StyleSheet } from 'react-native-unistyles';

import { fadeInto } from '@theme/index';

import { TAB_RESIZE, TabBarItem } from './TabBarItem';

/** Between the bar and the edge of the screen, or the buttons of the system. */
const EDGE = 24;
const ABOVE_SYSTEM = 8;

/** How far from the bottom of the screen the bar ends. */
export const barBottom = (insetBottom: number): number =>
  Math.max(insetBottom + ABOVE_SYSTEM, EDGE);

/**
 * The tab bar of Android: a capsule that floats over the page. It tells the tabs how much of the
 * screen it covers, so that every page can end above it.
 */
export function FloatingTabBar({
  state,
  descriptors,
  navigation,
  insets,
}: Readonly<BottomTabBarProps>) {
  const reportHeight = use(BottomTabBarHeightCallbackContext);

  const onSelect = (route: (typeof state.routes)[number], isFocused: boolean) => {
    // The stack of a tab listens to this: a second press goes back to its first page.
    const event = navigation.emit({
      type: 'tabPress',
      target: route.key,
      canPreventDefault: true,
      data: { behavior: { scrollToTop: isFocused, popToTop: isFocused } },
    });
    if (!isFocused && !event.defaultPrevented) {
      navigation.dispatch({
        ...CommonActions.navigate(route.name, route.params),
        target: state.key,
      });
    }
  };

  return (
    <View
      testID="tabs.bar"
      pointerEvents="box-none"
      style={styles.root(barBottom(insets.bottom))}
      onLayout={({ nativeEvent }) => {
        reportHeight?.(nativeEvent.layout.height);
      }}
    >
      <View pointerEvents="none" style={styles.fade} />
      <Animated.View layout={TAB_RESIZE} accessibilityRole="tablist" style={styles.bar}>
        {state.routes.map((route, index) => {
          const isFocused = index === state.index;
          const options = descriptors[route.key]?.options;
          return (
            <TabBarItem
              key={route.key}
              label={options?.title ?? route.name}
              icon={options?.tabBarIcon}
              isFocused={isFocused}
              testID={options?.tabBarButtonTestID}
              onPress={() => {
                onSelect(route, isFocused);
              }}
            />
          );
        })}
      </Animated.View>
    </View>
  );
}

const styles = StyleSheet.create((theme) => ({
  root: (bottom: number) => ({
    position: 'absolute',
    bottom: 0,
    start: 0,
    end: 0,
    alignItems: 'center',
    paddingBottom: bottom,
    paddingHorizontal: theme.spacing.gutter,
  }),
  // Rows fade out behind the bar instead of being cut by it.
  fade: {
    position: 'absolute',
    top: -theme.spacing.xl,
    bottom: 0,
    start: 0,
    end: 0,
    backgroundImage: fadeInto(theme.colors.background),
  },
  bar: {
    flexDirection: 'row',
    gap: theme.spacing.xxs,
    padding: theme.spacing.xs,
    borderRadius: theme.radii.full,
    backgroundColor: theme.colors.surface,
    ...theme.shadows.lg,
  },
}));
