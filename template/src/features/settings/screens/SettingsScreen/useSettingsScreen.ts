import type { BottomTabNavigationProp } from '@react-navigation/bottom-tabs';
import { useNavigation, type CompositeNavigationProp } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';

import { ENV } from '@config/env';
import { useCurrentUser, useLogout, useMeQuery } from '@features/auth';
import { TEXT_SIZE_OPTIONS } from '@features/settings/constants';
import { useCurrentAppIcon } from '@features/settings/hooks/useCurrentAppIcon'; // @tempo-feature:app-icons
import { useSupportMail } from '@features/settings/hooks/useSupportMail';
import type { MainTabsParamList, SettingsStackParamList } from '@navigation/types';
import { getQueryError } from '@services/http/queryError';
import { useLanguage } from '@services/i18n/useLanguage';
import { openUrlSafe, shareLink } from '@services/linking/linking';
import { useStoreUrl } from '@services/remote-config/useStoreUrl';
import type { ListItemProps } from '@shared/components';
import { useAppTheme } from '@theme/index';

type SettingsNavigation = CompositeNavigationProp<
  NativeStackNavigationProp<SettingsStackParamList, 'Settings'>,
  BottomTabNavigationProp<MainTabsParamList>
>;

/** Logic of the settings screen: current language/theme, section navigation and logout dialog. */
export function useSettingsScreen() {
  const { t } = useTranslation('settings');
  const navigation = useNavigation<SettingsNavigation>();
  const me = useMeQuery();
  const storedUser = useCurrentUser();
  const user = me.data ?? storedUser;
  const storeUrl = useStoreUrl();
  const supportMail = useSupportMail();
  const { language } = useLanguage();
  const { mode, fontScale } = useAppTheme();
  const fontScaleId =
    TEXT_SIZE_OPTIONS.find((option) => option.scale === fontScale)?.id ?? 'default';
  // @tempo-feature:app-icons:start
  const { value, names } = useCurrentAppIcon();
  // @tempo-feature:app-icons:end
  const logout = useLogout();
  const [isLogoutVisible, setIsLogoutVisible] = useState(false);

  const onPerson = () => {
    navigation.navigate('ProfileTab');
  };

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

  const supportRow: Partial<ListItemProps> = {
    ...supportMail,
    // @tempo-feature:help-center:start
    subtitle: undefined,
    accessibilityRole: 'button',
    showChevron: true,
    onPress: () => {
      navigation.navigate('Contact');
    },
    // @tempo-feature:help-center:end
  };

  const onShare = () => {
    if (storeUrl !== undefined) {
      void shareLink(t('share.message'), storeUrl);
    }
  };

  const onStore = () => {
    if (storeUrl !== undefined) {
      void openUrlSafe(storeUrl);
    }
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
    userError: user ? null : getQueryError(me),
    onRetryUser: () => {
      void me.refetch();
    },
    fullName: user ? `${user.firstName} ${user.lastName}` : '',
    email: user?.email,
    avatar: user?.image ? { uri: user.image } : undefined,
    hasStorePage: storeUrl !== undefined,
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
    onPerson,
    onLanguage,
    onTheme,
    onTextSize,
    onChangePassword,
    onDeleteAccount,
    supportRow,
    onShare,
    onStore,
    onPrivacyPolicy,
    onTerms,
    onAbout,
    onLogoutPress,
    onLogoutCancel,
    onLogoutConfirm,
  };
}
