import type { ReactNode } from 'react';
import { useTranslation } from 'react-i18next';

import { FieldPair } from '@features/items/components/FieldPair';
import type { Item } from '@features/items/types';
import { Button, FormNumberInput, FormTextField, Screen } from '@shared/components';

import { styles } from './styles';
import { useItemEditForm } from './useItemEditForm';

type ItemEditFormProps = Readonly<{
  item: Item;
  header: ReactNode;
  /** Called after saving, and when there was nothing to save. */
  onDone: () => void;
}>;

/** Screen with the values of an item and a button that saves them. The form starts with them once, so typing is never overwritten. */
export function ItemEditForm({ item, header, onDone }: ItemEditFormProps) {
  const { t } = useTranslation('items');
  const vm = useItemEditForm(item, onDone);

  return (
    <Screen
      preset="scroll"
      keyboardAware
      contentContainerStyle={styles.content}
      header={header}
      footer={{
        main: (
          <Button
            title={t('edit.submit')}
            fullWidth
            loading={vm.isPending}
            onPress={vm.onSubmit}
            testID="item-edit.submit-button"
          />
        ),
      }}
      testID="item-edit-screen"
    >
      <FormTextField
        control={vm.control}
        name="title"
        label={t('create.titleLabel')}
        returnKeyType="next"
        testID="item-edit.title-input"
      />
      <FieldPair
        first={
          <FormTextField
            control={vm.control}
            name="price"
            label={t('create.price')}
            keyboardType="decimal-pad"
            returnKeyType="next"
            testID="item-edit.price-input"
          />
        }
        second={
          <FormNumberInput
            control={vm.control}
            name="stock"
            label={t('edit.stock')}
            min={0}
            testID="item-edit.stock-input"
          />
        }
      />
      <FormTextField
        control={vm.control}
        name="category"
        label={t('create.category')}
        autoCapitalize="none"
        returnKeyType="next"
        testID="item-edit.category-input"
      />
      <FormTextField
        control={vm.control}
        name="description"
        label={t('create.description')}
        multiline
        testID="item-edit.description-input"
      />
    </Screen>
  );
}
