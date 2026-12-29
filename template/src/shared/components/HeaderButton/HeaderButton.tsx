import { View } from 'react-native';

import { GlassSurface } from '@shared/components/GlassSurface';
import { IconButton } from '@shared/components/IconButton';

import { styles } from './styles';
import type { HeaderButtonProps } from './types';

/** Round button at the top of a screen, with a dot when something new waits behind it. `Header` draws its own. */
export function HeaderButton({
  icon,
  accessibilityLabel,
  onPress,
  count = 0,
  onColor: isOnColor = false,
  testID,
}: HeaderButtonProps) {
  return (
    <GlassSurface interactive style={styles.root} solidStyle={isOnColor ? null : styles.solid}>
      <IconButton
        testID={testID}
        icon={icon}
        variant={isOnColor ? 'outlineOnColor' : 'ghost'}
        accessibilityLabel={accessibilityLabel}
        onPress={onPress}
      />
      {count > 0 && (
        <View
          testID={testID ? `${testID}.dot` : undefined}
          style={styles.dot}
          pointerEvents="none"
        />
      )}
    </GlassSurface>
  );
}
