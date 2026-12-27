import { Platform, View } from 'react-native';

import { styles } from './styles';
import type { ListGroupRowProps } from './types';

/** A row of a `ListGroup` for what is not a `ListItem`: a switch, a radio button, a person. */
export function ListGroupRow({ children, testID }: ListGroupRowProps) {
  return (
    <View testID={testID} style={styles.root}>
      {Platform.OS === 'ios' && <View style={styles.line} />}
      {children}
    </View>
  );
}
