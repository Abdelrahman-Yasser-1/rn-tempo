import { View } from 'react-native';

import type { Item } from '@features/items/types';
import { Image } from '@shared/components';

import { styles } from './styles';

type ItemPictureProps = Readonly<{
  item: Pick<Item, 'thumbnail' | 'category'>;
  /** Side of the picture on its ground. */
  size: number;
  /** Tells a screen reader what it shows. Leave it out next to the title of the item. */
  accessibilityLabel?: string;
  testID?: string;
}>;

/** The cut-out picture of an item on the colour of its category. It fills its parent. */
export function ItemPicture({ item, size, accessibilityLabel, testID }: ItemPictureProps) {
  return (
    <View style={styles.ground(item.category)}>
      <Image
        source={{ uri: item.thumbnail }}
        width={size}
        height={size}
        resizeMode="contain"
        transparent
        accessibilityLabel={accessibilityLabel}
        testID={testID}
      />
    </View>
  );
}
