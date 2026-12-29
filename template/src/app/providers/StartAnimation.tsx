import { useState } from 'react';
import { Appearance } from 'react-native';
import Animated from 'react-native-reanimated';
import { ScopedTheme } from 'react-native-unistyles';

import type { BootstrapState } from '@app/bootstrap/useBootstrap';
import { LottieAnimation } from '@shared/components';
import type { ThemeMode } from '@theme/tokens';

import { styles } from './styles';
import { useStartAnimation } from './useStartAnimation';

/** The first picture of the file is the logo of the native start screen, just as large. */
const STAGE_SIZE = 240;

type Props = Readonly<{ status: BootstrapState['status'] }>;

/**
 * Takes over from the native start screen, which looks the same, so the change cannot be seen. When
 * the app is ready, the logo takes one beat and the app appears. The app below is already in use.
 *
 * The native screen is light or dark as the phone is. The app may be set to the other mode, so this
 * one keeps that of the phone and fades from there.
 */
export function StartAnimation({ status }: Props) {
  const [phoneMode] = useState<ThemeMode>(() =>
    Appearance.getColorScheme() === 'dark' ? 'dark' : 'light',
  );

  return (
    <ScopedTheme name={phoneMode}>
      <Curtain status={status} />
    </ScopedTheme>
  );
}

function Curtain({ status }: Props) {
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
      <Animated.View style={logoStyle}>
        <LottieAnimation
          name="splash"
          size={STAGE_SIZE}
          waiting={!hasBeat}
          testID="start-animation.logo"
        />
      </Animated.View>
    </Animated.View>
  );
}
