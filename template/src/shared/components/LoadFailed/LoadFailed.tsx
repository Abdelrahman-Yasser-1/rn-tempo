import { useTranslation } from 'react-i18next';
import { View } from 'react-native';

import { normalizeError } from '@services/http/errors';
import { Button } from '@shared/components/Button';
import { Text } from '@shared/components/Text';

import { styles } from './styles';
import type { LoadFailedProps } from './types';

/**
 * One part of a screen that could not load: a short text and "Try again". For the end of a list or
 * a block between others. A whole screen uses `ErrorState`.
 */
export function LoadFailed({ error, title, onRetry, testID }: LoadFailedProps) {
  const { t } = useTranslation();
  const isOffline = error !== undefined && normalizeError(error).code === 'NETWORK';

  return (
    <View accessibilityRole="alert" testID={testID} style={styles.root}>
      <Text variant="bodySmall" color="textSecondary" align="center">
        {isOffline ? t('errorState.offlineTitle') : (title ?? t('loadFailed.title'))}
      </Text>
      {/* A button of its own width goes to the start of its parent. */}
      <View>
        <Button
          size="sm"
          variant="secondary"
          title={t('errorState.retry')}
          onPress={onRetry}
          testID={testID ? `${testID}.retry` : undefined}
        />
      </View>
    </View>
  );
}
