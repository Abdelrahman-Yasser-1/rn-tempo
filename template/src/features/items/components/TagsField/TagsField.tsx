import { useController, type Control } from 'react-hook-form';
import { useTranslation } from 'react-i18next';
import { View } from 'react-native';

import type { CreateItem, CreateItemInput } from '@features/items/types';
import { Chip, FieldLabel } from '@shared/components';

import { styles } from './styles';

type TagsFieldProps = Readonly<{
  control: Control<CreateItemInput, unknown, CreateItem>;
  options: readonly Readonly<{ value: string; label: string }>[];
  testID: string;
}>;

/** The tags of an item. There are only a few, so all of them are chips that can be switched on. */
export function TagsField({ control, options, testID }: TagsFieldProps) {
  const { t } = useTranslation('items');
  const { field } = useController({ control, name: 'tags' });

  return (
    <View style={styles.root} testID={testID}>
      <FieldLabel label={t('create.tags')} subLabel={t('create.optional')} />
      <View style={styles.chips}>
        {options.map(({ value, label }) => {
          const isChosen = field.value.includes(value);
          return (
            <Chip
              key={value}
              label={label}
              selected={isChosen}
              testID={`${testID}.${value}`}
              onPress={() => {
                field.onChange(
                  isChosen ? field.value.filter((tag) => tag !== value) : [...field.value, value],
                );
              }}
            />
          );
        })}
      </View>
    </View>
  );
}
