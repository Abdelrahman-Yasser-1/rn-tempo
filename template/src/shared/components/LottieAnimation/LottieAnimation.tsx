import LottieView from 'lottie-react-native';
import { View } from 'react-native';

import { styles } from './styles';
import type { LottieAnimationProps } from './types';
import { useLottieAnimation } from './useLottieAnimation';

/**
 * A Lottie animation of the app, in the colours of the theme. It is decoration: screen readers skip
 * it, so the text beside it has to say the same. With reduced motion it is a still picture.
 */
export function LottieAnimation({ size, testID, ...animation }: LottieAnimationProps) {
  const { viewRef, ...playback } = useLottieAnimation(animation);

  return (
    <View
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
      pointerEvents="none"
    >
      <LottieView ref={viewRef} {...playback} style={styles.frame(size)} testID={testID} />
    </View>
  );
}
