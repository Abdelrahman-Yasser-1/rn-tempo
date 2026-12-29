import type { ReactNode } from 'react';
import { View } from 'react-native';

import { styles } from './styles';

type FieldPairProps = Readonly<{ first: ReactNode; second: ReactNode }>;

/** Two short fields side by side, and below each other where there is no room for both. */
export function FieldPair({ first, second }: FieldPairProps) {
  return (
    <View style={styles.root}>
      <View style={styles.half}>{first}</View>
      <View style={styles.half}>{second}</View>
    </View>
  );
}
