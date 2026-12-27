import { Pressable } from 'react-native';
import Animated from 'react-native-reanimated';

import { Box } from '@shared/components/Box';
import { Text } from '@shared/components/Text';
import { HIT_SLOP } from '@shared/constants/touch';

import { styles } from './styles';
import type { SwitchProps } from './types';
import { useSwitch } from './useSwitch';

/** On/off toggle; the whole row is pressable. The label sits at the start by default, or the end. */
export function Switch({
  value: isOn,
  onValueChange,
  label,
  labelPosition = 'start',
  disabled: isDisabled = false,
  accessibilityLabel,
  accessibilityState,
  testID,
  ...rest
}: SwitchProps) {
  const state = { ...accessibilityState, checked: isOn, disabled: isDisabled };
  const { thumbStyle, onStyle } = useSwitch(isOn);
  styles.useVariants({ disabled: isDisabled, labelPosition });
  const isLabelAtEnd = labelPosition === 'end';

  const labelNode = (
    <Text
      testID={testID ? `${testID}.label` : undefined}
      style={styles.label}
      color={isDisabled ? 'textDisabled' : 'textPrimary'}
    >
      {label}
    </Text>
  );

  return (
    <Pressable
      accessibilityRole="switch"
      accessibilityLabel={accessibilityLabel ?? label}
      accessibilityState={state}
      hitSlop={HIT_SLOP}
      {...rest}
      testID={testID}
      disabled={isDisabled}
      style={styles.root}
      onPress={() => {
        onValueChange(!isOn);
      }}
    >
      {label !== undefined && !isLabelAtEnd && labelNode}
      {/* Always a view of its own: fading it must not move what is inside to another parent. */}
      <Box collapsable={false} style={styles.track}>
        <Box style={styles.trackOff} />
        <Animated.View style={[styles.trackOn, onStyle]} />
        <Animated.View style={[styles.thumb, thumbStyle]}>
          <Animated.View style={[styles.thumbOn, onStyle]} />
        </Animated.View>
      </Box>
      {label !== undefined && isLabelAtEnd && labelNode}
    </Pressable>
  );
}
