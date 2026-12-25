import Animated from 'react-native-reanimated';

import { Box } from '@shared/components/Box';
import { Icon } from '@shared/components/Icon';
import { Text } from '@shared/components/Text';
import { useEntrance } from '@shared/hooks/useEntrance';

import { styles } from './styles';
import type { FieldMessageProps } from './types';

/** Helper or error line under a form field, with an icon; errors come in and are announced politely. */
export function FieldMessage({ message, variant = 'helper', testID }: FieldMessageProps) {
  const isError = variant === 'error';
  const entranceStyle = useEntrance(isError);

  return (
    <Animated.View style={[styles.root, entranceStyle]}>
      <Box style={styles.icon}>
        <Icon
          name={isError ? 'alert-circle' : 'info'}
          size="sm"
          color={isError ? 'error' : 'textSecondary'}
        />
      </Box>
      <Text
        testID={testID}
        variant="caption"
        color={isError ? 'error' : 'textSecondary'}
        style={styles.text}
        accessibilityLiveRegion={isError ? 'polite' : undefined}
        accessibilityRole={isError ? 'alert' : undefined}
      >
        {message}
      </Text>
    </Animated.View>
  );
}
