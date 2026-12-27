import { useNavigation } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { useTranslation } from 'react-i18next';

import type { SettingsStackParamList } from '@navigation/types';
import { ListItem } from '@shared/components';

/** Settings row that opens the questions and answers. */
export function HelpRow() {
  const { t } = useTranslation('help');
  const navigation = useNavigation<NativeStackNavigationProp<SettingsStackParamList, 'Settings'>>();

  return (
    <ListItem
      title={t('title')}
      leading={{ type: 'icon', name: 'help', tone: 'blue' }}
      showChevron
      accessibilityRole="button"
      onPress={() => {
        navigation.navigate('Help');
      }}
      testID="settings.help"
    />
  );
}
