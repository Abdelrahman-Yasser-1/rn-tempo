import { View } from 'react-native';

import { ItemPicture } from '@features/items/components/ItemPicture';
import type { Item } from '@features/items/types';
import { categoryLabel } from '@features/items/utils/categories';
import { PressSurface, Text } from '@shared/components';
import { formatCurrency } from '@shared/utils';

import { styles } from './styles';

const PICTURE = 60;

type ItemRowProps = Readonly<{
  item: Item;
  language: string;
  onPress: (itemId: number) => void;
  testID?: string;
}>;

/** One item of the list: a white card with its picture, name, category and price. */
export function ItemRow({ item, language, onPress, testID }: ItemRowProps) {
  const category = categoryLabel(item.category, language);
  const price = formatCurrency(item.price, 'USD', language);

  return (
    <PressSurface
      accessibilityRole="button"
      accessibilityLabel={[item.title, category, price].join(', ')}
      testID={testID}
      outerStyle={styles.place}
      style={styles.card}
      onPress={() => {
        onPress(item.id);
      }}
    >
      <View style={styles.picture}>
        <ItemPicture item={item} size={PICTURE} />
      </View>
      <View style={styles.texts}>
        <Text variant="bodyMedium" numberOfLines={2}>
          {item.title}
        </Text>
        <Text variant="bodySmall" color="textSecondary" numberOfLines={1}>
          {category}
        </Text>
      </View>
      <Text variant="bodyStrong">{price}</Text>
    </PressSurface>
  );
}
