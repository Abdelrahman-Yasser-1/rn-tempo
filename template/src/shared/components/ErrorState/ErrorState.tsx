import { useTranslation } from 'react-i18next';
import { View } from 'react-native';

import { getErrorMessageKey, normalizeError } from '@services/http/errors';
import { Button } from '@shared/components/Button';
import { Icon } from '@shared/components/Icon';
import { LottieAnimation } from '@shared/components/LottieAnimation';
import { Text } from '@shared/components/Text';
import { STATE_ANIMATION_SIZE } from '@shared/constants/motion';

import { styles } from './styles';
import type { ErrorStateProps } from './types';

/** Error placeholder: translated message from an `ApiError` plus an optional Retry button. */
export function ErrorState({
  error,
  animated: isAnimated = false,
  title,
  message,
  onRetry,
  retryLabel,
  testID,
}: ErrorStateProps) {
  const { t } = useTranslation();
  const isOffline = error !== undefined && normalizeError(error).code === 'NETWORK';

  return (
    <View accessibilityRole="alert" testID={testID} style={styles.root}>
      {isAnimated ? (
        <LottieAnimation
          name={isOffline ? 'offline' : 'error'}
          size={STATE_ANIMATION_SIZE}
          testID={testID ? `${testID}.animation` : undefined}
        />
      ) : (
        <Icon name={isOffline ? 'wifi-off' : 'alert-circle'} size={48} color="error" />
      )}
      <Text testID={testID ? `${testID}.title` : undefined} variant="title" align="center">
        {title ?? t('errorState.title')}
      </Text>
      <Text testID={testID ? `${testID}.message` : undefined} color="textSecondary" align="center">
        {message ?? t(getErrorMessageKey(error), { ns: 'errors' })}
      </Text>
      {onRetry !== undefined && (
        <View style={styles.action}>
          <Button
            testID={testID ? `${testID}.retry` : undefined}
            title={retryLabel ?? t('errorState.retry')}
            icon="refresh"
            onPress={onRetry}
          />
        </View>
      )}
    </View>
  );
}
