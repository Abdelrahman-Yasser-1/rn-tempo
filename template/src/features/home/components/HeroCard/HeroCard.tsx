import { View } from 'react-native';

import { Button, Logo, Text } from '@shared/components';
import { useRtl } from '@shared/hooks';

import { styles } from './styles';
import type { HeroCardProps } from './types';

const LOGO = 184;
/** In Arabic the text starts where the small part of the logo is, so a smaller one stays whole. */
const LOGO_RTL = 150;

/** The large dark card of Home: one invitation with one button, over a big piece of the logo. */
export function HeroCard({ title, action, onPress, testID }: HeroCardProps) {
  const isRtl = useRtl();

  return (
    <View style={styles.root(isRtl)}>
      <View style={styles.logo(isRtl)} pointerEvents="none">
        <Logo width={isRtl ? LOGO_RTL : LOGO} color="accent" />
      </View>
      <Text variant="h1" color="onHero" style={styles.title}>
        {title}
      </Text>
      <Button title={action} variant="onColor" size="sm" onPress={onPress} testID={testID} />
    </View>
  );
}
