import { View } from 'react-native';

import { Button } from '@shared/components/Button';
import { Icon } from '@shared/components/Icon';
import { LottieAnimation } from '@shared/components/LottieAnimation';
import { StateTile } from '@shared/components/StateTile';
import { Text } from '@shared/components/Text';
import { STATE_ICON_SIZE } from '@shared/constants/icon';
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
      <Icon name={icon} size={STATE_ICON_SIZE} color="textPrimary" />
    ) : (
      <LottieAnimation
        name={animation}
        size={STATE_ANIMATION_SIZE}
        testID={testID ? `${testID}.animation` : undefined}
      />
    );

  return (
    <View testID={testID} style={styles.root}>
      {illustration ?? <StateTile>{art}</StateTile>}
      <Text testID={testID ? `${testID}.title` : undefined} variant="h2" align="center">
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
