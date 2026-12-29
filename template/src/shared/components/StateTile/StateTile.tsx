import { View } from 'react-native';

import { styles } from './styles';
import type { StateTileProps } from './types';

/** The white tile that holds the picture of an empty or failed screen. */
export function StateTile({ children }: StateTileProps) {
  return <View style={styles.root}>{children}</View>;
}
