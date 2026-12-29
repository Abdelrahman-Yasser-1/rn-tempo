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

  const header = <Header title={t('edit.title')} onBack={vm.onBack} testID="item-edit.header" />;

  // A failed refresh does not take the form away from somebody who is typing.
  if (vm.item !== undefined) {
    return <ItemEditForm item={vm.item} header={header} onDone={vm.onBack} />;
  }
  return (
    <Screen
      preset="scroll"
      contentContainerStyle={styles.content}
      header={header}
      testID="item-edit-screen"
    >
      {vm.error === null ? (
        <DetailsShimmer testID="item-edit.loading" />
      ) : (
        <ErrorState animated error={vm.error} onRetry={vm.onRetry} testID="item-edit.error" />
      )}
    </Screen>
  );
}
