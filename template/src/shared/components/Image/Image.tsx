import FastImage, { type ImageStyle } from '@d11/react-native-fast-image';
import { View } from 'react-native';

import { Bone } from '@shared/components/Bone';
import { Icon } from '@shared/components/Icon';
import { Skeleton } from '@shared/components/Skeleton';

import { styles } from './styles';
import type { ImageProps } from './types';
import { useImage } from './useImage';

/** A list opens with a dozen thumbnails, and an animation in each costs frames. */
const SHIMMER_MIN_WIDTH = 96;

// fast-image's ImageStyle extends RN's FlexStyle, which RN 0.88 no longer exports, so its type
// rejects sizing keys at compile time. They are valid at runtime, hence the cast on the fill style.
/**
 * Cached image (fast-image). A placeholder shows while it loads, and shimmers unless the image is
 * small. A fallback (an icon by default, or the `fallback` node) replaces it if loading fails.
 */
export function Image({
  source,
  accessibilityLabel,
  width,
  height,
  radius,
  resizeMode = 'cover',
  transparent: isTransparent = false,
  fallback,
  style,
  testID,
}: ImageProps) {
  const { isLoading, hasFailed, onLoad, onError } = useImage(source);
  const isLabelled = accessibilityLabel !== undefined;
  const hasShimmer =
    isLoading && !isTransparent && (width === undefined || width >= SHIMMER_MIN_WIDTH);
  styles.useVariants({ transparent: isTransparent });

  return (
    <View
      testID={testID}
      accessible={isLabelled}
      accessibilityRole={isLabelled ? 'image' : undefined}
      accessibilityLabel={accessibilityLabel}
      accessibilityElementsHidden={!isLabelled}
      importantForAccessibility={isLabelled ? 'yes' : 'no-hide-descendants'}
      style={styles.container({ width, height, radius })}
    >
      {hasFailed ? (
        <View testID={testID ? `${testID}.fallback` : undefined} style={styles.fallback}>
          {fallback ?? <Icon name="photo-off" color="textSecondary" />}
        </View>
      ) : (
        <>
          <FastImage
            testID={testID ? `${testID}.image` : undefined}
            source={source}
            resizeMode={resizeMode}
            style={[styles.image as unknown as ImageStyle, style]}
            onLoad={onLoad}
            onError={onError}
          />
          {hasShimmer && (
            <View
              testID={testID ? `${testID}.loading` : undefined}
              accessibilityElementsHidden
              importantForAccessibility="no-hide-descendants"
              style={styles.placeholder}
            >
              <Skeleton>
                <Bone height="100%" radius="none" />
              </Skeleton>
            </View>
          )}
        </>
      )}
    </View>
  );
}
