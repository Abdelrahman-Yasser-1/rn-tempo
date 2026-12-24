import { useNavigation } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { useState } from 'react';

import { useLogout } from '@features/auth';
import { TEXT_SIZE_OPTIONS } from '@features/settings/constants';
import { useCurrentAppIcon } from '@features/settings/hooks/useCurrentAppIcon'; // @tempo-feature:app-icons
import type { SettingsStackParamList } from '@navigation/types';
import { useLanguage } from '@services/i18n/useLanguage';
import { useAppTheme } from '@theme/index';

/** Logic of the settings screen: current language/theme, section navigation and logout dialog. */
export function useSettingsScreen() {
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
    onAbout,
    onLogoutPress,
    onLogoutCancel,
    onLogoutConfirm,
  };
}
