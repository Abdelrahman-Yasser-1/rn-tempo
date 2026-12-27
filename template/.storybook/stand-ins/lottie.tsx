import lottie from 'lottie-web/build/player/lottie_light';
import { useEffect, useRef, type ComponentRef } from 'react';
import type { StyleProp, ViewStyle } from 'react-native';

import { View } from '../../node_modules/react-native-unistyles/lib/module/components/native/View';

type LottieViewProps = Readonly<{
  source: object;
  autoPlay?: boolean;
  loop?: boolean;
  progress?: number;
  style?: StyleProp<ViewStyle>;
  testID?: string;
}>;

/** The same files as on a phone, drawn by the player for browsers. */
export default function LottieView({
  source,
  autoPlay = false,
  loop = true,
  progress = 0,
  style,
  testID,
}: LottieViewProps) {
  const frameRef = useRef<ComponentRef<typeof View>>(null);

  useEffect(() => {
    const player = lottie.loadAnimation({
      container: frameRef.current as Element,
      renderer: 'svg',
      autoplay: autoPlay,
      loop,
      // The player writes into the file it gets.
      animationData: structuredClone(source),
    });
    if (!autoPlay) {
      player.goToAndStop(Math.max(0, player.totalFrames - 1) * progress, true);
    }
    return () => {
      player.destroy();
    };
  }, [source, autoPlay, loop, progress]);

  return <View ref={frameRef} style={style} testID={testID} />;
}
