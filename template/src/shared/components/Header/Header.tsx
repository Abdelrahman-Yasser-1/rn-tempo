import { useTranslation } from 'react-i18next';
import { View } from 'react-native';
import Animated from 'react-native-reanimated';

import { GlassSurface, useGlassSurface } from '@shared/components/GlassSurface';
import { IconButton } from '@shared/components/IconButton';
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
  // Glass needs content behind it, so the header itself is see-through there.
  const shownVariant = variant === 'default' && isGlass ? 'transparent' : variant;
  // `default` is Unistyles' fallback variant, selected by passing nothing.
  styles.useVariants({ variant: shownVariant === 'default' ? undefined : shownVariant });
  const isOnColor = variant === 'onColor';
  const buttonVariant = isOnColor ? 'outlineOnColor' : 'ghost';
  const solid = isOnColor ? null : styles.solid;

  const shownActions = actions.slice(0, MAX_ACTIONS);

  return (
    <View testID={testID} style={styles.root}>
      <View style={styles.slot(onBack === undefined ? 0 : 1)}>
        {onBack !== undefined && (
          <GlassSurface interactive style={styles.button} solidStyle={solid}>
            <IconButton
              testID={testID ? `${testID}.back` : undefined}
              icon="chevron-left"
              variant={buttonVariant}
              accessibilityLabel={backLabel ?? t('header.back')}
              onPress={onBack}
            />
          </GlassSurface>
        )}
      </View>
      {/* The large title says the same, and one title is enough for a screen reader. */}
      <Animated.View
        style={[styles.titles, titleStyle]}
        accessibilityElementsHidden={hasLargeTitle}
        importantForAccessibility={hasLargeTitle ? 'no-hide-descendants' : 'auto'}
      >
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
          <GlassSurface
            key={action.testID ?? action.accessibilityLabel}
            interactive
            style={styles.button}
            solidStyle={solid}
          >
            <IconButton
              testID={action.testID}
              icon={action.icon}
              variant={buttonVariant}
              accessibilityLabel={action.accessibilityLabel}
              onPress={action.onPress}
            />
            {action.count !== undefined && action.count > 0 && (
              <View
                testID={action.testID ? `${action.testID}.dot` : undefined}
                style={styles.dot}
                pointerEvents="none"
              />
            )}
          </GlassSurface>
        ))}
      </View>
    </View>
  );
}
