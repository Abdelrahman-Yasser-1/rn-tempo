import { View } from 'react-native';
import { StyleSheet } from 'react-native-unistyles';

import { Icon } from '@shared/components';

/** Size of the shape behind the icon of the chosen tab in Material 3 Expressive. */
export const PILL = { width: 56, height: 32 };

const FILLED = { home: 'home-filled', user: 'user-filled', settings: 'settings-filled' } as const;

type TabIconProps = Readonly<{ name: keyof typeof FILLED; isFocused: boolean }>;

/** Icon of a tab: a line, or full on a pill for the chosen one. */
export function TabIcon({ name, isFocused }: TabIconProps) {
  if (!isFocused) {
    return <Icon name={name} color="textSecondary" />;
  }
  return (
    <View testID="tabs.pill" style={styles.pill}>
      <Icon name={FILLED[name]} color="onPrimaryContainer" />
    </View>
  );
}

const styles = StyleSheet.create((theme) => ({
  pill: {
    ...PILL,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: theme.radii.full,
    backgroundColor: theme.colors.primaryContainer,
  },
}));
