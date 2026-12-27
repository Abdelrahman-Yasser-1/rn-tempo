import { useTranslation } from 'react-i18next';
import { Platform, View } from 'react-native';
import Animated from 'react-native-reanimated';

import { Badge } from '@shared/components/Badge';
import { GlassSurface, useGlassSurface } from '@shared/components/GlassSurface';
import { IconButton } from '@shared/components/IconButton';
import { Text } from '@shared/components/Text';

import { styles } from './styles';
import type { HeaderProps } from './types';
import { useHeader } from './useHeader';

const MAX_ACTIONS = 3;

/**
 * Screen header: optional back button (its chevron mirrors in RTL), a title with an optional
 * subtitle and up to three trailing icon actions.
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
  // Android has its titles at the start, an iPhone in the middle.
  const isCentered = Platform.OS === 'ios';
  const align = isCentered ? 'center' : 'start';
  // Glass needs content behind it, so the header itself is see-through there.
  const shownVariant = variant === 'default' && isGlass ? 'transparent' : variant;
  // `default` is Unistyles' fallback variant, selected by passing nothing.
  styles.useVariants({ variant: shownVariant === 'default' ? undefined : shownVariant });
  const isOnColor = variant === 'onColor';
  const buttonVariant = isOnColor ? 'outlineOnColor' : 'ghost';

  return (
    <View testID={testID} style={[styles.root, isGlass && styles.roundButtons]}>
      {(isCentered || onBack !== undefined) && (
        <View style={styles.slot}>
          {onBack !== undefined && (
            <GlassSurface interactive style={styles.buttons} solidStyle={null}>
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
      )}
      {/* The large title says the same, and one title is enough for a screen reader. */}
      <Animated.View
        style={[
          styles.titles,
          !isCentered && onBack === undefined && styles.titlesAtEdge,
          titleStyle,
        ]}
        accessibilityElementsHidden={hasLargeTitle}
        importantForAccessibility={hasLargeTitle ? 'no-hide-descendants' : 'auto'}
      >
        <Text
          testID={testID ? `${testID}.title` : undefined}
          style={styles.title}
          variant="title"
          color={isOnColor ? 'onPrimary' : 'textPrimary'}
          align={align}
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
            color={isOnColor ? 'onPrimary' : 'textSecondary'}
            align={align}
            numberOfLines={1}
          >
            {subtitle}
          </Text>
        )}
      </Animated.View>
      <View style={[styles.slot, styles.end]}>
        {actions.length > 0 && (
          <GlassSurface interactive style={styles.buttons} solidStyle={null}>
            {actions.slice(0, MAX_ACTIONS).map((action) => (
              // The label can change with the number, and a new key would mount the button again.
              <View key={action.testID ?? action.accessibilityLabel}>
                <IconButton
                  testID={action.testID}
                  icon={action.icon}
                  variant={buttonVariant}
                  accessibilityLabel={action.accessibilityLabel}
                  onPress={action.onPress}
                />
                {action.count !== undefined && action.count > 0 && (
                  <View
                    style={styles.count}
                    pointerEvents="none"
                    accessibilityElementsHidden
                    importantForAccessibility="no-hide-descendants"
                  >
                    <Badge count={action.count} variant="error" size="sm" />
                  </View>
                )}
              </View>
            ))}
          </GlassSurface>
        )}
      </View>
    </View>
  );
}
