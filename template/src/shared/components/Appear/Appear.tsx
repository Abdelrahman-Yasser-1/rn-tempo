import type { ReactNode } from 'react';
import Animated from 'react-native-reanimated';

import { useEntrance } from '@shared/hooks/useEntrance';

import { styles } from './styles';
import type { AppearProps } from './types';
import { useAppear } from './useAppear';

type ContentProps = Readonly<{ isAnimated: boolean; testID?: string; children: ReactNode }>;

// A component of its own, so the entrance starts when the content is mounted.
function Content({ isAnimated, testID, children }: ContentProps) {
  const entranceStyle = useEntrance(isAnimated);

  return (
    <Animated.View testID={testID} style={[styles.root, entranceStyle]}>
      {children}
    </Animated.View>
  );
}

/**
 * Shows a placeholder until the content is ready, then lets the content come in. Content that is
 * ready from the start, for example from the cache, is simply there. No glass inside: it cannot fade.
 */
export function Appear({ isReady, placeholder, children, testID }: AppearProps) {
  const { wasWaiting } = useAppear(isReady);

  if (!isReady) {
    return <>{placeholder}</>;
  }
  return (
    <Content isAnimated={wasWaiting} testID={testID}>
      {children}
    </Content>
  );
}
