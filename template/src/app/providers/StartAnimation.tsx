// eslint-disable-next-line rn-tempo/restricted-syntax -- the shared Image shimmers while it loads
import { Image, type ImageRequireSource } from 'react-native';
import Animated from 'react-native-reanimated';

import type { BootstrapState } from '@app/bootstrap/useBootstrap';
import { LottieAnimation } from '@shared/components';

import { START_SCREEN } from './startScreen';
import { styles } from './styles';
import { useStartAnimation } from './useStartAnimation';

// eslint-disable-next-line @typescript-eslint/no-require-imports -- Metro bundles pictures by require
const LOGO = require('@assets/icons-source/splash-logo.png') as ImageRequireSource;
/** The file has room around the logo, so its canvas is twice as wide. */
const BEAT_SIZE = START_SCREEN.logo.width * 2;

/**
 * Takes over from the native start screen, which looks the same, so the change cannot be seen. When
 * the app is ready, the logo takes one beat and the app appears. The app below is already in use.
 */
export function StartAnimation({ status }: Readonly<{ status: BootstrapState['status'] }>) {
  const { isGone, hasBeat, curtainStyle, logoStyle } = useStartAnimation(status);

  if (isGone) {
    return null;
  }
  return (
    <Animated.View
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
      pointerEvents="none"
      collapsable={false}
      style={[styles.curtain, curtainStyle]}
      testID="start-animation"
    >
      <Animated.View style={[styles.stage, logoStyle]}>
        <Image source={LOGO} fadeDuration={0} style={styles.logo} testID="start-animation.logo" />
        {hasBeat && (
          <LottieAnimation name="splash" size={BEAT_SIZE} testID="start-animation.beat" />
        )}
      </Animated.View>
    </Animated.View>
  );
}
