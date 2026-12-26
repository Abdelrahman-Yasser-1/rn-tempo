import { useTranslation } from 'react-i18next';
import { View } from 'react-native';

import { Badge } from '@shared/components/Badge';
import { GlassSurface, useGlassSurface } from '@shared/components/GlassSurface';
import { IconButton } from '@shared/components/IconButton';
import { Text } from '@shared/components/Text';

import { styles } from './styles';
import type { HeaderProps } from './types';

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
  // Glass needs content behind it, so the header itself is see-through there.
  const shownVariant = variant === 'default' && isGlass ? 'transparent' : variant;
  // `default` is Unistyles' fallback variant, selected by passing nothing.
  styles.useVariants({ variant: shownVariant === 'default' ? undefined : shownVariant });
  const isOnColor = variant === 'onColor';
  const buttonVariant = isOnColor ? 'outlineOnColor' : 'ghost';

  return (
    <View testID={testID} style={[styles.root, isGlass && styles.roundButtons]}>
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
      <View style={styles.titles}>
        <Text
          testID={testID ? `${testID}.title` : undefined}
          style={styles.title}
          variant="title"
          color={isOnColor ? 'onPrimary' : 'textPrimary'}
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
            color={isOnColor ? 'onPrimary' : 'textSecondary'}
            align="center"
            numberOfLines={1}
          >
            {subtitle}
          </Text>
        )}
      </View>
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
