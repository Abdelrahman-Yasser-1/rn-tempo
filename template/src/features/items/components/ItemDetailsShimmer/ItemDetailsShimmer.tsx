import { View } from 'react-native';

import { Bone, Skeleton } from '@shared/components';

import { styles } from './styles';

/** The page of an item while it loads, with everything where it will be. */
export function ItemDetailsShimmer() {
  return (
    <Skeleton testID="item-details.loading">
      <View style={styles.picture} />
      <View style={styles.texts}>
        <Bone height={28} width="60%" />
        <Bone height={16} />
        <Bone height={16} width="70%" />
        <Bone height={72} radius="xl" />
      </View>
    </Skeleton>
  );
}
