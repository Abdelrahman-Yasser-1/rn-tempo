import { useNavigation } from '@react-navigation/native';

import { useSaveNotificationSettingsMutation } from '@features/notifications/api/mutations';
import { useNotificationSettingsQuery } from '@features/notifications/api/queries';
import { getQueryError } from '@services/http/queryError';

/** Logic of the screen with the topics: the saved switch, and saving a change at once. */
export function useNotificationSettingsScreen() {
  const navigation = useNavigation();
  const { data, error, fetchStatus, refetch } = useNotificationSettingsQuery();
  const { mutate } = useSaveNotificationSettingsMutation();

  return {
    settings: data,
    error: getQueryError({ data, error, fetchStatus }),
    onRetry: () => {
      void refetch();
    },
    onNews: (isOn: boolean) => {
      mutate({ news: isOn });
    },
    onBack: navigation.goBack,
  };
}
