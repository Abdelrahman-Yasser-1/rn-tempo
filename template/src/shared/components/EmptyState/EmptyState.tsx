import { View } from 'react-native';

import { Button } from '@shared/components/Button';
import { Icon } from '@shared/components/Icon';
import { LottieAnimation } from '@shared/components/LottieAnimation';
import { Text } from '@shared/components/Text';
import { STATE_ANIMATION_SIZE } from '@shared/constants/motion';

import { styles } from './styles';
import type { EmptyStateProps } from './types';

/** Placeholder for lists and screens with nothing to show, with an optional action. */
export function EmptyState({
  icon = 'search',
  animation,
  illustration,
  title,
  message,
  actionLabel,
  onAction,
  testID,
}: EmptyStateProps) {
  const art =
    animation === undefined ? (
      <Icon name={icon} size={48} color="textSecondary" />
    ) : (
      <LottieAnimation
        name={animation}
        size={STATE_ANIMATION_SIZE}
        testID={testID ? `${testID}.animation` : undefined}
      />
    );

  return (
    <View testID={testID} style={styles.root}>
      {illustration ?? art}
      <Text testID={testID ? `${testID}.title` : undefined} variant="title" align="center">
        {title}
      </Text>
      {message !== undefined && (
        <Text
          testID={testID ? `${testID}.message` : undefined}
          color="textSecondary"
          align="center"
        >
          {message}
        </Text>
      )}
      {actionLabel !== undefined && onAction !== undefined && (
        <View style={styles.action}>
          <Button
            testID={testID ? `${testID}.action` : undefined}
            title={actionLabel}
            onPress={onAction}
          />
        </View>
      )}
    </View>
  );
}
