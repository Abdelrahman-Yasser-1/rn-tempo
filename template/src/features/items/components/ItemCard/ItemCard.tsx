import { View } from 'react-native';

import { ItemPicture } from '@features/items/components/ItemPicture';
import type { Item } from '@features/items/types';
import { PressSurface, Text } from '@shared/components';
import { formatCurrency } from '@shared/utils';

import { styles } from './styles';

const PICTURE = 104;

type ItemCardProps = Readonly<{
  item: Item;
  language: string;
  onPress: (itemId: number) => void;
  testID?: string;
}>;

/** An item with a large picture, two of them side by side. */
export function ItemCard({ item, language, onPress, testID }: ItemCardProps) {
  const price = formatCurrency(item.price, 'USD', language);

  return (
    <PressSurface
      accessibilityRole="button"
      accessibilityLabel={[item.title, price].join(', ')}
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
        <Text variant="bodySmall" color="textSecondary">
          {price}
        </Text>
      </View>
    </PressSurface>
  );
}
