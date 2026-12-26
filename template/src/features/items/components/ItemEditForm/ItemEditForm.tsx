import { useTranslation } from 'react-i18next';
import { View } from 'react-native';

import type { Item } from '@features/items/types';
import { Button, FormNumberInput, FormTextField } from '@shared/components';

import { styles } from './styles';
import { useItemEditForm } from './useItemEditForm';

type ItemEditFormProps = Readonly<{
  item: Item;
  /** Called after saving, and when there was nothing to save. */
  onDone: () => void;
}>;

/** Form with the values of an item. It starts with them once, so typing is never overwritten. */
export function ItemEditForm({ item, onDone }: ItemEditFormProps) {
  const { t } = useTranslation('items');
  const vm = useItemEditForm(item, onDone);

  return (
    <View style={styles.root}>
      <FormTextField
        control={vm.control}
        name="title"
        label={t('create.titleLabel')}
        returnKeyType="next"
        testID="item-edit.title-input"
      />
      <FormTextField
        control={vm.control}
        name="price"
        label={t('create.price')}
        keyboardType="decimal-pad"
        returnKeyType="next"
        testID="item-edit.price-input"
      />
      <FormTextField
        control={vm.control}
        name="description"
        label={t('create.description')}
        multiline
        testID="item-edit.description-input"
      />
      <FormTextField
        control={vm.control}
        name="category"
        label={t('create.category')}
        autoCapitalize="none"
        returnKeyType="done"
        testID="item-edit.category-input"
      />
      <FormNumberInput
        control={vm.control}
        name="stock"
        label={t('edit.stock')}
        min={0}
        testID="item-edit.stock-input"
      />
      <Button
        title={t('edit.submit')}
        fullWidth
        loading={vm.isPending}
        onPress={vm.onSubmit}
        testID="item-edit.submit-button"
      />
    </View>
  );
}
