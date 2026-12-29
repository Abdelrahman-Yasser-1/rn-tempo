import { useTranslation } from 'react-i18next';
import { View } from 'react-native';

import { IconButton } from '@shared/components/IconButton';
import { Text } from '@shared/components/Text';

import { styles } from './styles';
import type { SheetHeaderProps } from './types';

/** Top of a sheet: its title and a round button that closes it. */
export function SheetHeader({ title, onClose, closeLabel, testID }: SheetHeaderProps) {
  const { t } = useTranslation();

  return (
    <View style={styles.root}>
      <Text variant="h2" accessibilityRole="header" style={styles.title}>
        {title}
      </Text>
      <IconButton
        testID={testID ? `${testID}.close` : undefined}
        icon="close"
        variant="secondary"
        accessibilityLabel={closeLabel ?? t('sheet.close')}
        onPress={onClose}
      />
    </View>
  );
}
