import { View } from 'react-native';

import { Text } from '@shared/components';

import { styles } from './styles';
import type { SettingsGroupProps } from './types';

/** Rows that belong together, on one surface under their name. */
export function SettingsGroup({ title, children }: SettingsGroupProps) {
  return (
    <View style={styles.root}>
      {title !== undefined && (
        <Text
          variant="caption"
          color="textSecondary"
          accessibilityRole="header"
          style={styles.title}
        >
          {title}
        </Text>
      )}
      <View style={styles.rows}>{children}</View>
    </View>
  );
}
