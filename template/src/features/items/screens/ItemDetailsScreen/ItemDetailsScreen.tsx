import type { RouteProp } from '@react-navigation/native';
import { useTranslation } from 'react-i18next';
import { View } from 'react-native';

import type { HomeStackParamList } from '@navigation/types';
import {
  Appear,
  DetailsShimmer,
  Dialog,
  ErrorState,
  Header,
  Image,
  Screen,
  Text,
} from '@shared/components';
import type { HeaderAction } from '@shared/components';
import { Button } from '@shared/components/Button'; // @tempo-feature:webview
import { formatCurrency } from '@shared/utils';

import { styles } from './styles';
import { useItemDetailsScreen } from './useItemDetailsScreen';

type ItemDetailsScreenProps = Readonly<{ route: RouteProp<HomeStackParamList, 'ItemDetails'> }>;

const IMAGE_HEIGHT = 240;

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

  let body;
  if (vm.isError) {
    body = <ErrorState error={vm.error} onRetry={vm.onRetry} testID="item-details.error" />;
  } else {
    body = (
      <Appear
        isReady={data !== undefined}
        placeholder={<DetailsShimmer testID="item-details.loading" />}
      >
        {data ? (
          <View style={styles.body}>
            <Image
              source={{ uri: data.thumbnail }}
              accessibilityLabel={data.title}
              height={IMAGE_HEIGHT}
              radius="lg"
              testID="item-details.image"
            />
            <Text variant="h2" accessibilityRole="header" testID="item-details.title">
              {data.title}
            </Text>
            <Text variant="title" color="primary" testID="item-details.price">
              {formatCurrency(data.price, 'USD', vm.language)}
            </Text>
            <View style={styles.facts}>
              <Text color="textSecondary" testID="item-details.category">
                {t('details.category', { category: data.category })}
              </Text>
              <Text color="textSecondary" testID="item-details.rating">
                {t('details.rating', { rating: data.rating })}
              </Text>
              <Text color="textSecondary" testID="item-details.stock">
                {t('details.stock', { stock: data.stock })}
              </Text>
            </View>
            <Text testID="item-details.description">{data.description}</Text>
            {/* @tempo-feature:webview:start */}
            <Button
              title={t('details.openProduct')}
              variant="outline"
              icon="external-link"
              fullWidth
              onPress={vm.onOpenProductPage}
              testID="item-details.open-product-button"
            />
            {/* @tempo-feature:webview:end */}
          </View>
        ) : null}
      </Appear>
    );
  }

  return (
    <Screen
      preset="scroll"
      contentContainerStyle={styles.content}
      header={
        <Header
          title={t('details.title')}
          onBack={vm.onBack}
          actions={data === undefined ? undefined : actions}
          testID="item-details.header"
        />
      }
      testID="item-details-screen"
    >
      {body}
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
