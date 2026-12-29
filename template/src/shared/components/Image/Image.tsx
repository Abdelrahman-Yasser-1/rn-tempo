import FastImage, { type ImageStyle } from '@d11/react-native-fast-image';
import type { ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { Pressable, View } from 'react-native';
import Animated from 'react-native-reanimated';

import { Bone } from '@shared/components/Bone';
import { Icon } from '@shared/components/Icon';
import { Skeleton } from '@shared/components/Skeleton';
import { useBreathe } from '@shared/hooks/useBreathe';
import { useReducedMotion } from '@shared/hooks/useReducedMotion';

import { styles } from './styles';
import type { ImageProps } from './types';
import { useImage } from './useImage';

/** A list opens with a dozen thumbnails, and an animation in each costs frames. */
const MOVING_MIN_WIDTH = 96;
/** The drawing in the place of a picture, as a part of its width. */
const DRAWING_PART = 0.36;
const DRAWING_MAX = 40;
const DRAWING_DEFAULT = 24;
const RETRY_ICON = 20;

const drawingSize = (width: number | undefined) =>
  width === undefined ? DRAWING_DEFAULT : Math.min(DRAWING_MAX, Math.round(width * DRAWING_PART));

/** On a coloured ground a block would hide the colour, so a drawing says that a picture will come. */
function Waiting({
  size,
  isMoving,
  testID,
}: Readonly<{ size: number; isMoving: boolean; testID?: string }>) {
  const breatheStyle = useBreathe(isMoving);

  return (
    <Animated.View
      testID={testID}
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
      style={[styles.middle, breatheStyle]}
    >
      <Icon name="photo" size={size} color="textSecondary" />
    </Animated.View>
  );
}

/** The box of the picture. Without a label it is decoration. */
function Frame({
  label,
  width,
  height,
  radius,
  transparent: isTransparent,
  testID,
  children,
}: Readonly<
  Pick<ImageProps, 'width' | 'height' | 'radius' | 'transparent' | 'testID'> & {
    label?: string;
    children: ReactNode;
  }
>) {
  const isLabelled = label !== undefined;
  styles.useVariants({ transparent: isTransparent });

  return (
    <View
      testID={testID}
      accessible={isLabelled}
      accessibilityRole={isLabelled ? 'image' : undefined}
      accessibilityLabel={label}
      accessibilityElementsHidden={!isLabelled}
      importantForAccessibility={isLabelled ? 'yes' : 'no-hide-descendants'}
      style={styles.container({ width, height, radius })}
    >
      {children}
    </View>
  );
}

// fast-image's ImageStyle extends RN's FlexStyle, which RN 0.88 no longer exports, so its type
// rejects sizing keys at compile time. They are valid at runtime, hence the cast on the fill style.
/**
 * Cached image (fast-image) that fades in. While it loads, a placeholder shimmers, or a drawing stands
 * on the ground of a transparent one; small ones do not move. A fallback (an icon by default, or the
 * `fallback` node) replaces it if loading fails, until the connection is back.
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
  retryable: isRetryable = false,
  style,
  testID,
}: ImageProps) {
  const { t } = useTranslation();
  const isReducedMotion = useReducedMotion();
  const { attempt, isLoading, hasFailed, canLoadAgain, onLoad, onError, onRetry } =
    useImage(source);
  const isLarge = width === undefined || width >= MOVING_MIN_WIDTH;
  const suffix = (part: string) => (testID ? `${testID}.${part}` : undefined);
  const frame = { width, height, radius, transparent: isTransparent, testID };
  styles.useVariants({ transparent: isTransparent });

  if (hasFailed) {
    // A fallback of its own, such as the initials of a person, is not a missing picture.
    const label =
      accessibilityLabel === undefined || fallback !== undefined
        ? accessibilityLabel
        : t('image.failed', { label: accessibilityLabel });
    const content = (
      <View testID={suffix('fallback')} style={styles.fallback}>
        {fallback ?? <Icon name="photo-off" size={drawingSize(width)} color="textSecondary" />}
      </View>
    );

    return isRetryable && canLoadAgain && label !== undefined ? (
      <Pressable
        testID={testID}
        accessibilityRole="button"
        accessibilityLabel={`${label}. ${t('image.retry')}`}
        onPress={onRetry}
        style={styles.container({ width, height, radius })}
      >
        {content}
        <View style={styles.retry}>
          <Icon name="refresh" size={RETRY_ICON} color="textPrimary" />
        </View>
      </Pressable>
    ) : (
      <Frame {...frame} label={label}>
        {content}
      </Frame>
    );
  }

  return (
    <Frame {...frame} label={accessibilityLabel}>
      {isLoading && isTransparent && (
        <Waiting
          size={drawingSize(width)}
          isMoving={isLarge && !isReducedMotion}
          testID={suffix('waiting')}
        />
      )}
      <FastImage
        key={attempt}
        testID={suffix('image')}
        source={source}
        resizeMode={resizeMode}
        // The library leaves the fade out for a picture that is still in memory.
        transition={isReducedMotion ? 'none' : 'fade'}
        style={[styles.image as unknown as ImageStyle, style]}
        onLoad={onLoad}
        onError={onError}
      />
      {isLoading && !isTransparent && isLarge && (
        <View
          testID={suffix('loading')}
          accessibilityElementsHidden
          importantForAccessibility="no-hide-descendants"
          style={styles.placeholder}
        >
          <Skeleton>
            <Bone height="100%" radius="none" />
          </Skeleton>
        </View>
      )}
    </Frame>
  );
}
