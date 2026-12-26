import { useTranslation } from 'react-i18next';
import { View } from 'react-native';

import { AppLockRow } from '@features/app-lock'; // @tempo-feature:app-lock
import { HelpRow } from '@features/help'; // @tempo-feature:help-center
import { NotificationTopicsRow } from '@features/notifications'; // @tempo-feature:notification-center
import { CrashReportsRow } from '@features/settings/components/CrashReportsRow';
import { NotificationsRow } from '@features/settings/components/NotificationsRow'; // @tempo-feature:push-notifications
import { SettingsGroup } from '@features/settings/components/SettingsGroup';
import { getNativeName } from '@services/i18n/languages';
import { Dialog, Header, Icon, ListItem, Screen, UserCard } from '@shared/components';

import { styles } from './styles';
import { useSettingsScreen } from './useSettingsScreen';

export function SettingsScreen() {
  const { t } = useTranslation('settings');
  const vm = useSettingsScreen();

  const themeNames = { system: t('theme.system'), light: t('theme.light'), dark: t('theme.dark') };

  const textSizeNames = {
    small: t('textSize.small'),
    default: t('textSize.default'),
    large: t('textSize.large'),
    extraLarge: t('textSize.extraLarge'),
  };

  return (
    <Screen
      preset="scroll"
      contentContainerStyle={styles.content}
      header={<Header title={t('title')} testID="settings.header" />}
      testID="settings-screen"
    >
      <SettingsGroup>
        <View style={styles.person}>
          <UserCard
            name={vm.fullName}
            meta={vm.email ? [vm.email] : []}
            avatarSource={vm.avatar}
            trailing={<Icon name="chevron-right" color="textSecondary" />}
            onPress={vm.onPerson}
            testID="settings.person"
          />
        </View>
      </SettingsGroup>
      <SettingsGroup title={t('groups.preferences')}>
        {/* @tempo-feature:push-notifications:start */}
        <NotificationsRow />
        {/* @tempo-feature:push-notifications:end */}
        {/* @tempo-feature:notification-center:start */}
        <NotificationTopicsRow />
        {/* @tempo-feature:notification-center:end */}
        <ListItem
          title={t('language.title')}
          subtitle={getNativeName(vm.language)}
          left={<Icon name="globe" />}
          showChevron
          showDivider
          accessibilityRole="button"
          onPress={vm.onLanguage}
          testID="settings.language"
        />
        <ListItem
          title={t('theme.title')}
          subtitle={themeNames[vm.mode]}
          left={<Icon name="moon" />}
          showChevron
          showDivider
          accessibilityRole="button"
          onPress={vm.onTheme}
          testID="settings.theme"
        />
        {/* @tempo-feature:app-icons:start */}
        <ListItem
          title={t('appIcon.title')}
          subtitle={vm.appIconLabel}
          left={<Icon name="apps" />}
          showChevron
          showDivider
          accessibilityRole="button"
          onPress={vm.onAppIcon}
          testID="settings.app-icon"
        />
        {/* @tempo-feature:app-icons:end */}
        <ListItem
          title={t('textSize.title')}
          subtitle={textSizeNames[vm.fontScaleId]}
          left={<Icon name="abc" />}
          showChevron
          accessibilityRole="button"
          onPress={vm.onTextSize}
          testID="settings.text-size"
        />
      </SettingsGroup>
      <SettingsGroup title={t('groups.security')}>
        {/* @tempo-feature:app-lock:start */}
        <AppLockRow />
        {/* @tempo-feature:app-lock:end */}
        <CrashReportsRow />
        <ListItem
          title={t('changePassword.title', { ns: 'account' })}
          left={<Icon name="lock" />}
          showChevron
          showDivider
          accessibilityRole="button"
          onPress={vm.onChangePassword}
          testID="settings.change-password"
        />
        <ListItem
          title={t('deleteAccount.title', { ns: 'account' })}
          left={<Icon name="user-x" />}
          showChevron
          accessibilityRole="button"
          onPress={vm.onDeleteAccount}
          testID="settings.delete-account"
        />
      </SettingsGroup>
      <SettingsGroup title={t('groups.help')}>
        {/* @tempo-feature:help-center:start */}
        <HelpRow />
        {/* @tempo-feature:help-center:end */}
        <ListItem
          {...vm.supportRow}
          title={t('support.title')}
          left={<Icon name="mail" />}
          showDivider
          testID="settings.support"
        />
        {vm.hasStorePage ? (
          <>
            <ListItem
              title={t('share.title')}
              left={<Icon name="share-2" />}
              showDivider
              accessibilityRole="button"
              onPress={vm.onShare}
              testID="settings.share"
            />
            <ListItem
              title={t('store.title')}
              subtitle={t('store.subtitle')}
              left={<Icon name="star" />}
              showDivider
              accessibilityRole="link"
              onPress={vm.onStore}
              testID="settings.store"
            />
          </>
        ) : null}
        <ListItem
          title={t('legal.privacyPolicy', { ns: 'common' })}
          left={<Icon name="shield-lock" />}
          showDivider
          accessibilityRole="link"
          onPress={vm.onPrivacyPolicy}
          testID="settings.privacy-policy"
        />
        <ListItem
          title={t('legal.terms', { ns: 'common' })}
          left={<Icon name="file-text" />}
          showDivider
          accessibilityRole="link"
          onPress={vm.onTerms}
          testID="settings.terms"
        />
        <ListItem
          title={t('about.title')}
          left={<Icon name="info" />}
          showChevron
          accessibilityRole="button"
          onPress={vm.onAbout}
          testID="settings.about"
        />
      </SettingsGroup>
      <SettingsGroup>
        <ListItem
          title={t('logout.title')}
          left={<Icon name="logout" color="error" />}
          accessibilityRole="button"
          onPress={vm.onLogoutPress}
          testID="settings.logout"
        />
      </SettingsGroup>
      <Dialog
        visible={vm.isLogoutVisible}
        title={t('logout.dialogTitle')}
        message={t('logout.dialogMessage')}
        confirmLabel={t('logout.confirm')}
        destructive
        onConfirm={vm.onLogoutConfirm}
        onCancel={vm.onLogoutCancel}
        testID="settings.logout-dialog"
      />
    </Screen>
  );
}
