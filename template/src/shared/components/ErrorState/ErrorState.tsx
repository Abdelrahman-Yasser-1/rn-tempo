import { useTranslation } from 'react-i18next';
import { View } from 'react-native';

import { getErrorMessageKey, normalizeError } from '@services/http/errors';
import { Button } from '@shared/components/Button';
import { Icon } from '@shared/components/Icon';
import { LottieAnimation } from '@shared/components/LottieAnimation';
import { StateTile } from '@shared/components/StateTile';
import { Text } from '@shared/components/Text';
import { STATE_ICON_SIZE } from '@shared/constants/icon';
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
  const messageKey = getErrorMessageKey(error);
  const isUnreachable = error !== undefined && normalizeError(error).code === 'NETWORK';
  // A developer's own backend that is not running has a text of its own.
  const isOffline = messageKey === 'network';

  return (
    <View accessibilityRole="alert" testID={testID} style={styles.root}>
      <StateTile>
        {isAnimated ? (
          <LottieAnimation
            name={isUnreachable ? 'offline' : 'error'}
            size={STATE_ANIMATION_SIZE}
            testID={testID ? `${testID}.animation` : undefined}
          />
        ) : (
          <Icon
            name={isUnreachable ? 'wifi-off' : 'alert-circle'}
            size={STATE_ICON_SIZE}
            color="textPrimary"
          />
        )}
      </StateTile>
      <Text testID={testID ? `${testID}.title` : undefined} variant="h2" align="center">
        {title ?? t(isOffline ? 'errorState.offlineTitle' : 'errorState.title')}
      </Text>
      <Text testID={testID ? `${testID}.message` : undefined} color="textSecondary" align="center">
        {message ?? (isOffline ? t('errorState.offlineMessage') : t(messageKey, { ns: 'errors' }))}
      </Text>
      {onRetry !== undefined && (
        <View style={styles.action}>
          <Button
            testID={testID ? `${testID}.retry` : undefined}
            title={retryLabel ?? t('errorState.retry')}
            onPress={onRetry}
          />
        </View>
      )}
    </View>
  );
}
