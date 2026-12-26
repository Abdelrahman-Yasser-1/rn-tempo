import { useNavigation } from '@react-navigation/native';

import { useSaveNotificationSettingsMutation } from '@features/notifications/api/mutations';
import { useNotificationSettingsQuery } from '@features/notifications/api/queries';

/** Logic of the screen with the topics: the saved switch, and saving a change at once. */
export function useNotificationSettingsScreen() {
  const navigation = useNavigation();
  const { data, error, refetch } = useNotificationSettingsQuery();
  const { mutate } = useSaveNotificationSettingsMutation();

  return {
    settings: data,
    error,
    onRetry: () => {
      void refetch();
    },
    onNews: (isOn: boolean) => {
      mutate({ news: isOn });
    },
    onBack: navigation.goBack,
  };
}
