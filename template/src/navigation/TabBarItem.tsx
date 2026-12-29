import type { BottomTabNavigationOptions } from '@react-navigation/bottom-tabs';
import { Pressable } from 'react-native';
import Animated, { FadeIn, LinearTransition } from 'react-native-reanimated';
import { StyleSheet } from 'react-native-unistyles';

import { Text } from '@shared/components';
import { MOTION_MS } from '@shared/constants/motion';

const HEIGHT = 52;
const MIN_WIDTH = 60;
const ICON_SIZE = 23;
/** More would push the other tabs off the screen. */
const MAX_FONT_SCALE = 1.2;

// Both leave the movement out when the phone is set to reduce motion.
export const TAB_RESIZE = LinearTransition.duration(MOTION_MS.base);
const APPEAR = FadeIn.duration(MOTION_MS.base);

type TabBarItemProps = Readonly<{
  label: string;
  icon: BottomTabNavigationOptions['tabBarIcon'];
  isFocused: boolean;
  onPress: () => void;
  testID?: string;
}>;

/** One tab: an icon, and for the chosen one also its name, on a dark capsule. */
export function TabBarItem({ label, icon, isFocused, onPress, testID }: TabBarItemProps) {
  styles.useVariants({ focused: isFocused });

  return (
    <Animated.View layout={TAB_RESIZE} style={styles.capsule}>
      <Pressable
        testID={testID}
        accessibilityRole="tab"
        accessibilityLabel={label}
        accessibilityState={{ selected: isFocused }}
        style={styles.item}
        onPress={onPress}
      >
        {typeof icon === 'function' && icon({ focused: isFocused, color: '', size: ICON_SIZE })}
        {isFocused && (
          <Animated.View entering={APPEAR} style={styles.label}>
            <Text
              variant="label"
              color="onPrimary"
              numberOfLines={1}
              maxFontSizeMultiplier={MAX_FONT_SCALE}
            >
              {label}
            </Text>
          </Animated.View>
        )}
      </Pressable>
    </Animated.View>
  );
}

const styles = StyleSheet.create((theme) => ({
  capsule: {
    // Cuts off the name while the capsule grows.
    overflow: 'hidden',
    borderRadius: theme.radii.full,
    variants: {
      focused: {
        true: { flexShrink: 1, backgroundColor: theme.colors.primary },
        false: {},
      },
    },
  },
  item: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: theme.spacing.sm,
    minWidth: MIN_WIDTH,
    height: HEIGHT,
    variants: {
      focused: {
        true: { paddingHorizontal: theme.spacing.gutter },
        false: {},
      },
    },
  },
  label: {
    flexShrink: 1,
  },
}));
