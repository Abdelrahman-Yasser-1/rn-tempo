import { StyleSheet, Text, View } from 'react-native';

/** A box in the place of something that a browser does not have. */
export function OnlyOnPhone({ name }: Readonly<{ name: string }>) {
  return (
    <View style={styles.box}>
      <Text style={styles.text}>{`${name}: only on a phone`}</Text>
    </View>
  );
}

// Readable on all eight themes.
const styles = StyleSheet.create({
  box: {
    flexGrow: 1,
    minHeight: 120,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
    borderStyle: 'dashed',
    borderColor: '#6b7280',
    backgroundColor: '#e5e7eb',
  },
  text: { color: '#1f2937' },
});
