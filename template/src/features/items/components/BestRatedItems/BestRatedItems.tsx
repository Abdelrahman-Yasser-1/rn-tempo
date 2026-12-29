import { useTranslation } from 'react-i18next';
import { View } from 'react-native';

import { ItemCard } from '@features/items/components/ItemCard';
import { BEST_RATED } from '@features/items/constants';
import { Appear, Bone, LoadFailed, Skeleton, Text } from '@shared/components';

import { styles } from './styles';
import { useBestRatedItems } from './useBestRatedItems';

type BestRatedItemsProps = Readonly<{ testID?: string }>;

/**
 * The best rated items with their pictures, for the Home screen. With nothing to show it leaves no gap.
 */
export function BestRatedItems({ testID }: BestRatedItemsProps) {
  const { t } = useTranslation('items');
  const { items, error, isEmpty, language, onItemPress, onRetry } = useBestRatedItems();
  const suffix = (part: string) => (testID ? `${testID}.${part}` : undefined);

  if (isEmpty) {
    return null;
  }
  return (
    <View testID={testID} style={styles.root}>
      <Text variant="h3" style={styles.title}>
        {t('sorts.rating')}
      </Text>
      {error === null ? (
        <Appear
          isReady={items !== undefined}
          placeholder={
            <Skeleton testID={suffix('loading')}>
              <View style={styles.grid}>
                {Array.from({ length: BEST_RATED }, (_, index) => (
                  <View key={index} style={styles.waiting}>
                    <Bone height="100%" radius="xl" />
                  </View>
                ))}
              </View>
            </Skeleton>
          }
        >
          <View style={styles.grid}>
            {items?.map((item, index) => (
              <ItemCard
                key={item.id}
                item={item}
                language={language}
                onPress={onItemPress}
                testID={suffix(`item-${String(index)}`)}
              />
            ))}
          </View>
        </Appear>
      ) : (
        <LoadFailed error={error} onRetry={onRetry} testID={suffix('error')} />
      )}
    </View>
  );
}
