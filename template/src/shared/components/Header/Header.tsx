import { useTranslation } from 'react-i18next';
import { View } from 'react-native';
import Animated from 'react-native-reanimated';

import { useGlassSurface } from '@shared/components/GlassSurface';
import { HeaderButton } from '@shared/components/HeaderButton';
import { Text } from '@shared/components/Text';

import { styles } from './styles';
import type { HeaderProps } from './types';
import { useHeader } from './useHeader';

const MAX_ACTIONS = 3;

/**
 * Screen header: a round back button (its chevron mirrors in RTL), a title in the middle with an
 * optional subtitle, and up to three round actions.
 */
export function Header({
  title,
  subtitle,
  onBack,
  backLabel,
  actions = [],
  variant = 'default',
  testID,
}: HeaderProps) {
  const { t } = useTranslation();
  const isGlass = useGlassSurface();
  const { titleStyle, hasLargeTitle } = useHeader();
  // Glass needs content behind it, so the header itself is see-through there. A large title
  // starts where the bar is.
  const shownVariant =
    variant === 'default' && (isGlass || hasLargeTitle) ? 'transparent' : variant;
  // `default` is Unistyles' fallback variant, selected by passing nothing.
  styles.useVariants({ variant: shownVariant === 'default' ? undefined : shownVariant });
  const isOnColor = variant === 'onColor';

  const shownActions = actions.slice(0, MAX_ACTIONS);

  return (
    <View testID={testID} style={styles.root}>
      <View style={styles.slot(onBack === undefined ? 0 : 1)}>
        {onBack !== undefined && (
          <HeaderButton
            testID={testID ? `${testID}.back` : undefined}
            icon="chevron-left"
            onColor={isOnColor}
            accessibilityLabel={backLabel ?? t('header.back')}
            onPress={onBack}
          />
        )}
      </View>
      {/* The large title says the same, and one title is enough for a screen reader. */}
      <Animated.View
        style={[styles.titles, titleStyle]}
        accessibilityElementsHidden={hasLargeTitle}
        importantForAccessibility={hasLargeTitle ? 'no-hide-descendants' : 'auto'}
      >
        {title !== undefined && (
          <Text
            testID={testID ? `${testID}.title` : undefined}
            style={styles.title}
            variant="title"
            color={isOnColor ? 'onHero' : 'textPrimary'}
            align="center"
            numberOfLines={1}
            accessibilityRole="header"
          >
            {title}
          </Text>
        )}
        {subtitle !== undefined && subtitle !== '' && (
          <Text
            testID={testID ? `${testID}.subtitle` : undefined}
            style={styles.title}
            variant="caption"
            color={isOnColor ? 'onHero' : 'textSecondary'}
            align="center"
            numberOfLines={1}
          >
            {subtitle}
          </Text>
        )}
      </Animated.View>
      <View style={[styles.slot(shownActions.length), styles.end]}>
        {shownActions.map((action) => (
          // The label can change with the number, and a new key would mount the button again.
          <HeaderButton
            key={action.testID ?? action.accessibilityLabel}
            {...action}
            onColor={isOnColor}
          />
        ))}
      </View>
    </View>
  );
}
