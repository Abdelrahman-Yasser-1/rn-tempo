import { createContext, use } from 'react';
import { View } from 'react-native';

import { Text } from '@shared/components/Text';

import { styles } from './styles';
import type { ListGroupProps } from './types';

const ListGroupContext = createContext(false);

/** Whether the row is inside a `ListGroup`, which gives it its shape. */
export function useListGroup() {
  return use(ListGroupContext);
}

/**
 * Rows that belong together, under their name. One white shape with lines on an iPhone, single
 * rows close to each other on Android.
 */
export function ListGroup({ title, note, children, testID }: ListGroupProps) {
  return (
    <View testID={testID} style={styles.root}>
      {title !== undefined && (
        <Text variant="label" color="textSecondary" accessibilityRole="header" style={styles.title}>
          {title}
        </Text>
      )}
      <View style={styles.group}>
        <View style={styles.rows}>
          <ListGroupContext value={true}>{children}</ListGroupContext>
        </View>
      </View>
      {note !== undefined && (
        <Text variant="caption" color="textSecondary" style={styles.title}>
          {note}
        </Text>
      )}
    </View>
  );
}
