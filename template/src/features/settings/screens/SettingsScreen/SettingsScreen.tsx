import { useTranslation } from 'react-i18next';

import { AppLockRow } from '@features/app-lock'; // @tempo-feature:app-lock
import { HelpRow } from '@features/help'; // @tempo-feature:help-center
import { NotificationTopicsRow } from '@features/notifications'; // @tempo-feature:notification-center
import { CrashReportsRow } from '@features/settings/components/CrashReportsRow';
import { NotificationsRow } from '@features/settings/components/NotificationsRow'; // @tempo-feature:push-notifications
import { getNativeName } from '@services/i18n/languages';
import {
  Dialog,
  Header,
  Icon,
  ListGroup,
  ListGroupRow,
  LoadFailed,
  ListItem,
  Screen,
  UserCard,
} from '@shared/components';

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
      largeTitle={t('title')}
      contentContainerStyle={styles.content}
      header={<Header title={t('title')} testID="settings.header" />}
      testID="settings-screen"
    >
      {vm.userError ? (
        <LoadFailed error={vm.userError} onRetry={vm.onRetryUser} />
      ) : (
        <ListGroup>
          <ListGroupRow>
            <UserCard
              name={vm.fullName}
              meta={vm.email ? [vm.email] : []}
              avatarSource={vm.avatar}
              trailing={<Icon name="chevron-right" size={18} color="textSecondary" />}
              onPress={vm.onPerson}
              testID="settings.person"
            />
          </ListGroupRow>
        </ListGroup>
      )}
      <ListGroup title={t('groups.preferences')}>
        {/* @tempo-feature:push-notifications:start */}
        <NotificationsRow />
        {/* @tempo-feature:push-notifications:end */}
        {/* @tempo-feature:notification-center:start */}
        <NotificationTopicsRow />
        {/* @tempo-feature:notification-center:end */}
        <ListItem
          title={t('language.title')}
          value={getNativeName(vm.language)}
          leading={{ type: 'icon', name: 'globe' }}
          showChevron
          accessibilityRole="button"
          onPress={vm.onLanguage}
          testID="settings.language"
        />
        <ListItem
          title={t('theme.title')}
          value={themeNames[vm.mode]}
          leading={{ type: 'icon', name: 'moon' }}
          showChevron
          accessibilityRole="button"
          onPress={vm.onTheme}
          testID="settings.theme"
        />
        {/* @tempo-feature:app-icons:start */}
        <ListItem
          title={t('appIcon.title')}
          value={vm.appIconLabel}
          leading={{ type: 'icon', name: 'apps' }}
          showChevron
          accessibilityRole="button"
          onPress={vm.onAppIcon}
          testID="settings.app-icon"
        />
        {/* @tempo-feature:app-icons:end */}
        <ListItem
          title={t('textSize.title')}
          value={textSizeNames[vm.fontScaleId]}
          leading={{ type: 'icon', name: 'abc' }}
          showChevron
          accessibilityRole="button"
          onPress={vm.onTextSize}
          testID="settings.text-size"
        />
      </ListGroup>
      <ListGroup title={t('groups.security')}>
        {/* @tempo-feature:app-lock:start */}
        <AppLockRow />
        {/* @tempo-feature:app-lock:end */}
        <CrashReportsRow />
        <ListItem
          title={t('changePassword.title', { ns: 'account' })}
          leading={{ type: 'icon', name: 'lock' }}
          showChevron
          accessibilityRole="button"
          onPress={vm.onChangePassword}
          testID="settings.change-password"
        />
        <ListItem
          title={t('deleteAccount.title', { ns: 'account' })}
          leading={{ type: 'icon', name: 'user-x' }}
          showChevron
          destructive
          accessibilityRole="button"
          onPress={vm.onDeleteAccount}
          testID="settings.delete-account"
        />
      </ListGroup>
      <ListGroup title={t('groups.help')}>
        {/* @tempo-feature:help-center:start */}
        <HelpRow />
        {/* @tempo-feature:help-center:end */}
        <ListItem
          {...vm.supportRow}
          title={t('support.title')}
          leading={{ type: 'icon', name: 'mail' }}
          testID="settings.support"
        />
        {vm.hasStorePage ? (
          <>
            <ListItem
              title={t('share.title')}
              leading={{ type: 'icon', name: 'share-2' }}
              accessibilityRole="button"
              onPress={vm.onShare}
              testID="settings.share"
            />
            <ListItem
              title={t('store.title')}
              subtitle={t('store.subtitle')}
              leading={{ type: 'icon', name: 'star' }}
              accessibilityRole="link"
              onPress={vm.onStore}
              testID="settings.store"
            />
          </>
        ) : null}
        <ListItem
          title={t('legal.privacyPolicy', { ns: 'common' })}
          leading={{ type: 'icon', name: 'shield-lock' }}
          accessibilityRole="link"
          onPress={vm.onPrivacyPolicy}
          testID="settings.privacy-policy"
        />
        <ListItem
          title={t('legal.terms', { ns: 'common' })}
          leading={{ type: 'icon', name: 'file-text' }}
          accessibilityRole="link"
          onPress={vm.onTerms}
          testID="settings.terms"
        />
        <ListItem
          title={t('about.title')}
          leading={{ type: 'icon', name: 'info' }}
          showChevron
          accessibilityRole="button"
          onPress={vm.onAbout}
          testID="settings.about"
        />
      </ListGroup>
      <ListGroup>
        <ListItem
          title={t('logout.title')}
          leading={{ type: 'icon', name: 'logout' }}
          accessibilityRole="button"
          onPress={vm.onLogoutPress}
          testID="settings.logout"
        />
      </ListGroup>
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
