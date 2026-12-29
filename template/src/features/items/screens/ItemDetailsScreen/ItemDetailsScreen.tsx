import type { RouteProp } from '@react-navigation/native';
import { useTranslation } from 'react-i18next';
import { View } from 'react-native';

import { ItemDetailsShimmer } from '@features/items/components/ItemDetailsShimmer';
import { ItemFacts } from '@features/items/components/ItemFacts';
import { ItemPicture } from '@features/items/components/ItemPicture';
import type { HomeStackParamList } from '@navigation/types';
import { Appear, Dialog, ErrorState, Header, Screen, Text } from '@shared/components';
import type { HeaderAction } from '@shared/components';
import { Button } from '@shared/components/Button'; // @tempo-feature:webview
import { formatCurrency } from '@shared/utils';

import { styles } from './styles';
import { useItemDetailsScreen } from './useItemDetailsScreen';

type ItemDetailsScreenProps = Readonly<{ route: RouteProp<HomeStackParamList, 'ItemDetails'> }>;

const PICTURE = 280;

export function ItemDetailsScreen({ route }: ItemDetailsScreenProps) {
  const { t } = useTranslation('items');
  const vm = useItemDetailsScreen(route);
  const { data } = vm;

  const actions: readonly HeaderAction[] = [
    {
      icon: 'pencil',
      accessibilityLabel: t('details.edit'),
      onPress: vm.onEdit,
      testID: 'item-details.edit-button',
    },
    {
      icon: 'trash',
      accessibilityLabel: t('details.delete'),
      onPress: vm.onDeletePress,
      testID: 'item-details.delete-button',
    },
  ];

  return (
    <Screen
      preset="scroll"
      underHeader={!vm.isError}
      contentContainerStyle={styles.content}
      header={
        <Header
          variant="transparent"
          onBack={vm.onBack}
          actions={data === undefined ? undefined : actions}
          testID="item-details.header"
        />
      }
      testID="item-details-screen"
    >
      {vm.isError ? (
        <ErrorState animated error={vm.error} onRetry={vm.onRetry} testID="item-details.error" />
      ) : (
        <Appear isReady={data !== undefined} placeholder={<ItemDetailsShimmer />}>
          {data && (
            <>
              <View style={styles.picture}>
                <ItemPicture
                  item={data}
                  size={PICTURE}
                  retryable
                  accessibilityLabel={data.title}
                  testID="item-details.image"
                />
              </View>
              <View style={styles.body}>
                <View style={styles.name}>
                  <Text variant="h1" style={styles.title} testID="item-details.title">
                    {data.title}
                  </Text>
                  <Text variant="h2" accessibilityRole="text" testID="item-details.price">
                    {formatCurrency(data.price, 'USD', vm.language)}
                  </Text>
                </View>
                <Text color="textSecondary" style={styles.text} testID="item-details.description">
                  {data.description}
                </Text>
                <ItemFacts item={data} language={vm.language} />
                {/* @tempo-feature:webview:start */}
                <Button
                  title={t('details.openProduct')}
                  icon="external-link"
                  fullWidth
                  onPress={vm.onOpenProductPage}
                  testID="item-details.open-product-button"
                />
                {/* @tempo-feature:webview:end */}
              </View>
            </>
          )}
        </Appear>
      )}
      <Dialog
        visible={vm.isDeleteVisible}
        title={t('delete.title')}
        message={t('delete.message', { title: data?.title })}
        confirmLabel={t('delete.confirm')}
        destructive
        loading={vm.isDeleting}
        onConfirm={vm.onDeleteConfirm}
        onCancel={vm.onDeleteCancel}
        testID="item-details.delete-dialog"
      />
    </Screen>
  );
}
