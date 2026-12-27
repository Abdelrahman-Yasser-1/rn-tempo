import type { RouteProp } from '@react-navigation/native';
import { useTranslation } from 'react-i18next';

import { ItemEditForm } from '@features/items/components/ItemEditForm';
import type { HomeStackParamList } from '@navigation/types';
import { DetailsShimmer, ErrorState, Header, Screen } from '@shared/components';

import { styles } from './styles';
import { useItemEditScreen } from './useItemEditScreen';

type ItemEditScreenProps = Readonly<{ route: RouteProp<HomeStackParamList, 'ItemEdit'> }>;

export function ItemEditScreen({ route }: ItemEditScreenProps) {
  const { t } = useTranslation('items');
  const vm = useItemEditScreen(route);

  let body = <DetailsShimmer testID="item-edit.loading" />;
  if (vm.item !== undefined) {
    // A failed refresh does not take the form away from somebody who is typing.
    body = <ItemEditForm item={vm.item} onDone={vm.onBack} />;
  } else if (vm.error !== null) {
    body = <ErrorState animated error={vm.error} onRetry={vm.onRetry} testID="item-edit.error" />;
  }

  return (
    <Screen
      preset="scroll"
      keyboardAware
      contentContainerStyle={styles.content}
      header={<Header title={t('edit.title')} onBack={vm.onBack} testID="item-edit.header" />}
      testID="item-edit-screen"
    >
      {body}
    </Screen>
  );
}
