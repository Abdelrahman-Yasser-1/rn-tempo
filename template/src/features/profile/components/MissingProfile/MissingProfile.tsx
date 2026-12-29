import { View } from 'react-native';

import { useMeQuery } from '@features/auth';
import { getQueryError } from '@services/http/queryError';
import { ErrorState, Loader } from '@shared/components';

import { styles } from './styles';

/**
 * Stands in for a profile that nobody has loaded yet: the app started without a connection, or a
 * link opened the screen first. The query puts the user in the store, and the screen shows again.
 */
export function MissingProfile() {
  const { data, error: queryError, fetchStatus, refetch } = useMeQuery();
  const error = getQueryError({ data, error: queryError, fetchStatus });

  if (error) {
    return (
      <ErrorState
        animated
        error={error}
        onRetry={() => {
          void refetch();
        }}
        testID="profile.missing.error"
      />
    );
  }
  return (
    <View style={styles.loader}>
      <Loader testID="profile.missing.loader" />
    </View>
  );
}
