import { View } from 'react-native';

import { Image } from '@shared/components/Image';
import { PressSurface } from '@shared/components/PressSurface';
import { HIT_SLOP } from '@shared/constants/touch';

import { styles } from './styles';
import type { CardProps } from './types';

const DEFAULT_MEDIA_HEIGHT = 160;

/**
 * Surface container with an optional image across the top (`media`). Becomes a pressable button
 * when `onPress` is given. Compose rows inside it with `CardSection`.
 */
export function Card({
  variant = 'elevated',
  padding = 'lg',
  media,
  children,
  onPress,
  testID,
  ...rest
}: CardProps) {
  styles.useVariants({ variant, padding });

  const body = (
    <>
      {media !== undefined && (
        <View testID={testID ? `${testID}.media` : undefined} style={styles.media}>
          <Image
            source={media.source}
            accessibilityLabel={media.accessibilityLabel}
            height={media.height ?? DEFAULT_MEDIA_HEIGHT}
            resizeMode={media.resizeMode}
          />
          {media.overlay !== undefined && (
            <View pointerEvents="box-none" style={styles.overlay}>
              {media.overlay}
            </View>
          )}
        </View>
      )}
      <View style={styles.content}>{children}</View>
    </>
  );

  if (onPress === undefined) {
    return (
      <View testID={testID} style={styles.root}>
        {body}
      </View>
    );
  }

  return (
    <PressSurface
      accessibilityRole="button"
      hitSlop={HIT_SLOP}
      {...rest}
      testID={testID}
      onPress={onPress}
      style={styles.root}
    >
      {body}
    </PressSurface>
  );
}
