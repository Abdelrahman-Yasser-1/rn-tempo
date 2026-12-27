import { StyleSheet } from 'react-native-unistyles';

import { Text } from '@shared/components';

/** More would push the label out of the bar, which does not grow. */
const MAX_FONT_SCALE = 1.2;

type TabLabelProps = Readonly<{ isFocused: boolean; children: string }>;

/** Name of a tab, below its icon. */
export function TabLabel({ isFocused, children }: TabLabelProps) {
  return (
    <Text
      variant="caption"
      color={isFocused ? 'textPrimary' : 'textSecondary'}
      numberOfLines={1}
      maxFontSizeMultiplier={MAX_FONT_SCALE}
      style={styles.label}
    >
      {children}
    </Text>
  );
}

const styles = StyleSheet.create((theme) => ({
  label: {
    marginTop: theme.spacing.xs,
  },
}));
