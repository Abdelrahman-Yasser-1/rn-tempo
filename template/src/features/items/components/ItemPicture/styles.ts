import { StyleSheet } from 'react-native-unistyles';

import { categoryGround } from '@features/items/utils/categories';

export const styles = StyleSheet.create((theme) => ({
  ground: (category: string) => ({
    flex: 1,
    alignItems: 'center' as const,
    justifyContent: 'center' as const,
    ...categoryGround(theme, category),
  }),
}));
