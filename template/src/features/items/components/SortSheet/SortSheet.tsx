import { useTranslation } from 'react-i18next';

import { ITEM_SORTS } from '@features/items/constants';
import type { ItemSort } from '@features/items/types';
import { PickerSheet, Radio, RadioGroup } from '@shared/components';

type SortSheetProps = Readonly<{
  visible: boolean;
  value: ItemSort;
  onSelect: (sort: ItemSort) => void;
  onClose: () => void;
}>;

/** Bottom sheet with the ways to sort the list. A choice closes it. */
export function SortSheet({ visible: isVisible, value, onSelect, onClose }: SortSheetProps) {
  const { t } = useTranslation('items');

  return (
    <PickerSheet
      visible={isVisible}
      title={t('list.sortTitle')}
      onClose={onClose}
      testID="items-list.sort-sheet"
    >
      <RadioGroup
        value={value}
        onChange={(sort) => {
          onSelect(sort as ItemSort);
        }}
      >
        {ITEM_SORTS.map(({ value: sort, labelKey }) => (
          <Radio key={sort} value={sort} label={t(labelKey)} testID={`items-list.sort-${sort}`} />
        ))}
      </RadioGroup>
    </PickerSheet>
  );
}
