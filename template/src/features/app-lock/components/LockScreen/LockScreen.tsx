import { useTranslation } from 'react-i18next';
import { View } from 'react-native';

import { Button, Logo, Text } from '@shared/components';

import { styles } from './styles';
import type { LockScreenProps } from './types';
import { useLockScreen } from './useLockScreen';

const LOGO_SIZE = 96;

/** What a person sees instead of the app until the phone knows them. Logging out always works. */
export function LockScreen({ plain: isPlain = false }: LockScreenProps) {
  const { t } = useTranslation('app-lock');
  const vm = useLockScreen(isPlain);

  if (isPlain) {
    return (
      <View style={styles.root} testID="app-lock.cover">
        <View style={styles.texts}>
          <Logo tile width={LOGO_SIZE} testID="app-lock.logo" />
        </View>
      </View>
    );
  }

  return (
    <View style={styles.root} testID="app-lock.locked">
      <View style={styles.texts}>
        <Logo tile width={LOGO_SIZE} testID="app-lock.logo" />
        <Text variant="title" align="center" accessibilityRole="header">
          {t('locked.title')}
        </Text>
        {vm.hasFailed && (
          <Text align="center" color="textSecondary" accessibilityLiveRegion="polite">
            {t('failed')}
          </Text>
        )}
        {vm.hasNoScreenLock && (
          <Text align="center" color="textSecondary" accessibilityLiveRegion="polite">
            {t('locked.noScreenLock')}
          </Text>
        )}
      </View>
      <View style={styles.actions}>
        <Button
          title={t('locked.unlock')}
          fullWidth
          onPress={vm.onUnlock}
          testID="app-lock.unlock"
        />
        <Button
          title={t('locked.logout')}
          variant="ghost"
          fullWidth
          onPress={vm.onLogout}
          testID="app-lock.logout"
        />
      </View>
    </View>
  );
}
