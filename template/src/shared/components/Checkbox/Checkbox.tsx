import { Pressable } from 'react-native';

import { Box } from '@shared/components/Box';
import { Icon } from '@shared/components/Icon';
import { Text } from '@shared/components/Text';
import { HIT_SLOP } from '@shared/constants/touch';

import { styles } from './styles';
import type { CheckboxProps } from './types';

/** Labelled checkbox; the whole row is the touch target. */
export function Checkbox({
  checked: isChecked,
  onChange,
  label,
  disabled: isDisabled = false,
  accessibilityLabel,
  accessibilityState,
  testID,
  ...rest
}: CheckboxProps) {
  const state = { ...accessibilityState, checked: isChecked, disabled: isDisabled };
  styles.useVariants({ checked: isChecked, disabled: isDisabled });

  return (
    <Pressable
      accessibilityRole="checkbox"
      accessibilityLabel={accessibilityLabel ?? label}
      accessibilityState={state}
      hitSlop={HIT_SLOP}
      {...rest}
      testID={testID}
      disabled={isDisabled}
      style={styles.root}
      onPress={() => {
        onChange(!isChecked);
      }}
    >
      {/* Always a view of its own: fading it must not move what is inside to another parent. */}
      <Box collapsable={false} style={styles.box}>
        {isChecked && <Icon name="check" size={16} color="onPrimary" />}
      </Box>
      {label !== undefined && (
        <Text
          testID={testID ? `${testID}.label` : undefined}
          color={isDisabled ? 'textDisabled' : 'textPrimary'}
        >
          {label}
        </Text>
      )}
    </Pressable>
  );
}
