import { View } from 'react-native';
import Animated from 'react-native-reanimated';

import { PLACES } from '@features/onboarding/utils/fanPlaces';
import { Icon, Logo, Text } from '@shared/components';

import { styles } from './styles';
import type { CardFanProps, FanCardProps } from './types';
import { useCardFan, useFanCard } from './useCardFan';

/** The drawing above the text of a slide: five cards that open out like a hand of cards. */
export function CardFan({ faces, isOpen }: CardFanProps) {
  const { scale, open, onLayout } = useCardFan(isOpen);

  return (
    <View
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
      pointerEvents="none"
      style={styles.room}
      onLayout={onLayout}
    >
      <View style={styles.canvas(scale)}>
        {PLACES.map((place, index) => {
          const face = faces.at(index);
          return face && <FanCard key={place.id} face={face} place={place} open={open} />;
        })}
      </View>
    </View>
  );
}

function FanCard({ face, place, open }: FanCardProps) {
  const cardStyle = useFanCard(place, open);
  const isTop = place.id === 'top';

  return (
    <Animated.View style={[styles.card(place), cardStyle]}>
      {face.kind === 'word' && (
        <Text
          variant={isTop ? 'display' : 'h1'}
          color={place.content}
          maxFontSizeMultiplier={1}
          style={isTop && styles.topWord}
        >
          {face.word}
        </Text>
      )}
      {face.kind === 'icon' && (
        <Icon name={face.icon} size={isTop ? 72 : 40} color={place.content} />
      )}
      {face.kind === 'logo' && <Logo width={104} color={place.content} />}
    </Animated.View>
  );
}
