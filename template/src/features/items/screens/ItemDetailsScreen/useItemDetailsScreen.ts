import { useNavigation, type RouteProp } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';

import { useDeleteItemMutation } from '@features/items/api/mutations';
import { useItemQuery } from '@features/items/api/queries';
import { PRODUCT_PAGE_URL } from '@features/items/constants'; // @tempo-feature:webview
import { navigationRef } from '@navigation/navigationRef'; // @tempo-feature:webview
import type { HomeStackParamList } from '@navigation/types';
import { getQueryError } from '@services/http/queryError';
import { useLanguage } from '@services/i18n/useLanguage';
import { useDisclosure, useFocusNotifyOnChangeProps } from '@shared/hooks';

/** Logic of the item details screen: route param, item query, retry, edit, delete and back navigation. */
export function useItemDetailsScreen(route: RouteProp<HomeStackParamList, 'ItemDetails'>) {
  const navigation = useNavigation<NativeStackNavigationProp<HomeStackParamList, 'ItemDetails'>>();
  const { itemId } = route.params;
  const { language } = useLanguage();
  const notifyOnChangeProps = useFocusNotifyOnChangeProps();
  const {
    data,
    error: queryError,
    fetchStatus,
    refetch,
  } = useItemQuery(itemId, {
    notifyOnChangeProps,
  });

  const error = getQueryError({ data, error: queryError, fetchStatus });
  const { mutate: deleteItem, isPending: isDeleting } = useDeleteItemMutation();
  const deleteDialog = useDisclosure();

  const onEdit = () => {
    navigation.navigate('ItemEdit', { itemId });
  };

  const onDeleteConfirm = () => {
    deleteItem(itemId, { onSuccess: navigation.goBack, onError: deleteDialog.close });
  };

  const onRetry = () => {
    void refetch();
  };
  // @tempo-feature:webview:start

  const onOpenProductPage = () => {
    if (navigationRef.isReady()) {
      navigationRef.navigate('WebView', {
        url: PRODUCT_PAGE_URL,
        title: data?.title,
      });
    }
  };
  // @tempo-feature:webview:end

  return {
    language,
    data,
    error,
    isError: error !== null,
    isDeleting,
    isDeleteVisible: deleteDialog.isOpen,
    onEdit,
    onDeletePress: deleteDialog.open,
    onDeleteConfirm,
    onDeleteCancel: deleteDialog.close,
    onRetry,
    // @tempo-feature:webview:start
    onOpenProductPage,
    // @tempo-feature:webview:end
    onBack: navigation.goBack,
  };
}
