import { StyleSheet } from 'react-native-unistyles';

import { categoryTint } from '@features/items/utils/categories';

export const styles = StyleSheet.create((theme) => ({
  ground: (category: string) => ({
    flex: 1,
    alignItems: 'center' as const,
    justifyContent: 'center' as const,
    backgroundColor: categoryTint(theme, category),
  }),
}));
