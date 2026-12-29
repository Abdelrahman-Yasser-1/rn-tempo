import { useTranslation } from 'react-i18next';
import { View } from 'react-native';

import type { Item } from '@features/items/types';
import { categoryLabel } from '@features/items/utils/categories';
import { Icon, Text } from '@shared/components';
import { formatNumber } from '@shared/utils';

import { styles } from './styles';

type ItemFactsProps = Readonly<{ item: Item; language: string }>;

/** Category, rating and stock of an item, side by side for as long as they fit. */
export function ItemFacts({ item, language }: ItemFactsProps) {
  const { t } = useTranslation('items');
  const facts = [
    {
      key: 'category',
      label: t('details.category'),
      value: categoryLabel(item.category, language),
    },
    {
      key: 'rating',
      label: t('details.rating'),
      value: t('details.ratingValue', { rating: item.rating }),
      hasStar: true,
    },
    { key: 'stock', label: t('details.stock'), value: formatNumber(item.stock, language) },
  ];

  return (
    <View style={styles.root}>
      {facts.map(({ key, label, value, hasStar = false }) => (
        <View key={key} accessible style={styles.fact} testID={`item-details.${key}`}>
          <Text variant="bodySmall" color="textSecondary">
            {label}
          </Text>
          <View style={styles.value}>
            {hasStar && <Icon name="star-filled" size="sm" color="spark" />}
            <Text variant="bodyStrong">{value}</Text>
          </View>
        </View>
      ))}
    </View>
  );
}
