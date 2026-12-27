import { useTranslation } from 'react-i18next';
// eslint-disable-next-line rn-tempo/restricted-syntax -- the shared Image shimmers while it loads
import { Image, View, type ImageRequireSource } from 'react-native';

import { Button, Text } from '@shared/components';

import { styles } from './styles';
import type { LockScreenProps } from './types';
import { useLockScreen } from './useLockScreen';

// eslint-disable-next-line @typescript-eslint/no-require-imports -- Metro bundles pictures by require
const LOGO = require('@assets/icons-source/splash-logo.png') as ImageRequireSource;

/** The logo of the start screen, without a fade: a cover has to be there at once. */
function Logo() {
  return <Image source={LOGO} fadeDuration={0} style={styles.logo} testID="app-lock.logo" />;
}

/** What a person sees instead of the app until the phone knows them. Logging out always works. */
export function LockScreen({ plain: isPlain = false }: LockScreenProps) {
  const { t } = useTranslation('app-lock');
  const vm = useLockScreen(isPlain);

  if (isPlain) {
    return (
      <View style={styles.root} testID="app-lock.cover">
        <View style={styles.texts}>
          <Logo />
        </View>
      </View>
    );
  }

  return (
    <View style={styles.root} testID="app-lock.locked">
      <View style={styles.texts}>
        <Logo />
        <Text variant="title" align="center" accessibilityRole="header">
          {t('locked.title')}
        </Text>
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
