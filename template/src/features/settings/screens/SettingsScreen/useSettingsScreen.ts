import { useNavigation } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';

import { APP_VERSION } from '@config/constants';
import { ENV } from '@config/env';
import { useLogout } from '@features/auth';
import { TEXT_SIZE_OPTIONS } from '@features/settings/constants';
import { useCurrentAppIcon } from '@features/settings/hooks/useCurrentAppIcon'; // @tempo-feature:app-icons
import type { SettingsStackParamList } from '@navigation/types';
import { useLanguage } from '@services/i18n/useLanguage';
import { openEmail, openUrlSafe } from '@services/linking/linking';
import { useAppTheme } from '@theme/index';

/** Logic of the settings screen: current language/theme, section navigation and logout dialog. */
export function useSettingsScreen() {
  const { t } = useTranslation('settings');
  const navigation = useNavigation<NativeStackNavigationProp<SettingsStackParamList, 'Settings'>>();
  const { language } = useLanguage();
  const { mode, fontScale } = useAppTheme();
  const fontScaleId =
    TEXT_SIZE_OPTIONS.find((option) => option.scale === fontScale)?.id ?? 'default';
  // @tempo-feature:app-icons:start
  const { value, names } = useCurrentAppIcon();
  // @tempo-feature:app-icons:end
  const logout = useLogout();
  const [isLogoutVisible, setIsLogoutVisible] = useState(false);

  const onLanguage = () => {
    navigation.navigate('Language');
  };

  const onTheme = () => {
    navigation.navigate('Theme');
  };

  const onTextSize = () => {
    navigation.navigate('TextSize');
  };

  const onChangePassword = () => {
    navigation.navigate('ChangePassword');
  };

  const onDeleteAccount = () => {
    navigation.navigate('DeleteAccount');
  };

  const onSupport = () => {
    void openEmail({
      to: ENV.SUPPORT_EMAIL,
      subject: t('support.subject', { version: APP_VERSION }),
    });
  };

  const onPrivacyPolicy = () => {
    void openUrlSafe(ENV.PRIVACY_POLICY_URL);
  };

  const onTerms = () => {
    void openUrlSafe(ENV.TERMS_URL);
  };

  const onAbout = () => {
    navigation.navigate('About');
  };

  const onLogoutPress = () => {
    setIsLogoutVisible(true);
  };

  const onLogoutCancel = () => {
    setIsLogoutVisible(false);
  };

  const onLogoutConfirm = () => {
    setIsLogoutVisible(false);
    void logout();
  };

  return {
    language,
    mode,
    fontScaleId,
    // @tempo-feature:app-icons:start
    appIconLabel: value ? names[value] : undefined,
    onAppIcon: () => {
      navigation.navigate('AppIcon');
    },
    // @tempo-feature:app-icons:end
    isLogoutVisible,
    onLanguage,
    onTheme,
    onTextSize,
    onChangePassword,
    onDeleteAccount,
    onSupport,
    onPrivacyPolicy,
    onTerms,
    onAbout,
    onLogoutPress,
    onLogoutCancel,
    onLogoutConfirm,
  };
}
