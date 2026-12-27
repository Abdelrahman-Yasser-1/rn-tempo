import type { ComponentType, ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { Platform, View } from 'react-native';

import { APP_BUNDLE_ID, APP_VERSION } from '@config/constants';
import { ENV, isProd } from '@config/env';
import { isCrashReportingConfigured } from '@services/crash-reporting/crashReporting';
import type { FlagKey } from '@services/flags/flags';
import { resolveBaseUrl } from '@services/http/client';
import { Button, Header, Screen, Switch, Text, TextField } from '@shared/components';

import { styles } from './styles';
import { FLAG_KEYS, useDebugFlag, useDebugMenuScreen } from './useDebugMenuScreen';

const BUNDLE_SUFFIX: Record<typeof ENV.APP_ENV, string> = {
  dev: '.dev',
  staging: '.staging',
  prod: '',
};

/**
 * The "API source" controls exist in dev builds only. The `require` sits directly inside this exact
 * `if`, which Metro folds away in release bundles, so they (and the storage keys they use) never ship.
 */
function loadApiSourceControls(): ComponentType | null {
  if (__DEV__ && !isProd) {
    // eslint-disable-next-line @typescript-eslint/no-require-imports -- guarded require keeps the api source controls out of release bundles
    const { ApiSourceControls } = require('@features/debug/components/ApiSourceControls') as {
      ApiSourceControls: ComponentType;
    };
    return ApiSourceControls;
  }
  return null;
}

const ApiSourceControls = loadApiSourceControls();

type SectionProps = { title: string; children: ReactNode };

function Section({ title, children }: Readonly<SectionProps>) {
  return (
    <View style={styles.section}>
      <Text accessibilityRole="header" variant="title">
        {title}
      </Text>
      {children}
    </View>
  );
}

type InfoRowProps = { label: string; value: string };

function InfoRow({ label, value }: Readonly<InfoRowProps>) {
  return (
    <View style={styles.row}>
      <Text color="textSecondary" variant="bodySmall">
        {label}
      </Text>
      <Text selectable style={styles.value} variant="label">
        {value}
      </Text>
    </View>
  );
}

type ActionProps = {
  label: string;
  onPress: () => void;
  testID: string;
  isSecondary?: boolean;
};

function Action({ label, onPress, testID, isSecondary = false }: Readonly<ActionProps>) {
  return (
    <Button
      onPress={onPress}
      testID={testID}
      title={label}
      variant={isSecondary ? 'secondary' : 'primary'}
    />
  );
}

function FlagRow({ flag }: Readonly<{ flag: FlagKey }>) {
  const { isEnabled, onChange } = useDebugFlag(flag);
  return (
    <Switch
      label={flag}
      onValueChange={onChange}
      testID={`debug-menu.flag.${flag}`}
      value={isEnabled}
    />
  );
}

/** Non-prod only. Environment info, API URL and flag overrides, frame rate, logs and data reset tools. */
export function DebugMenuScreen() {
  const { t } = useTranslation('app');
  const vm = useDebugMenuScreen();

  return (
    <Screen
      contentContainerStyle={styles.content}
      preset="scroll"
      header={<Header title={t('debug.title')} onBack={vm.onBack} testID="debug-menu.header" />}
      testID="debug-menu-screen"
    >
      <Section title={t('debug.env.title')}>
        <InfoRow label={t('debug.env.appEnv')} value={ENV.APP_ENV} />
        <InfoRow label={t('debug.env.version')} value={APP_VERSION} />
        <InfoRow
          label={t('debug.env.platform')}
          value={`${Platform.OS} ${String(Platform.Version)}`}
        />
        <InfoRow
          label={t('debug.env.bundleId')}
          value={`${APP_BUNDLE_ID}${BUNDLE_SUFFIX[ENV.APP_ENV]}`}
        />
        <InfoRow label={t('debug.env.apiBaseUrl')} value={resolveBaseUrl()} />
      </Section>

      <Section title={t('debug.apiUrl.title')}>
        <TextField
          accessibilityLabel={t('debug.apiUrl.title')}
          autoCapitalize="none"
          autoCorrect={false}
          keyboardType="url"
          onChangeText={vm.onApiUrlChange}
          placeholder={ENV.API_BASE_URL}
          testID="debug-menu.api-url-input"
          value={vm.apiUrl}
        />
        <Text color="textSecondary" variant="caption">
          {t('debug.apiUrl.hint')}
        </Text>
        <View style={styles.buttons}>
          <Action
            label={t('debug.apiUrl.save')}
            onPress={vm.onApiUrlSave}
            testID="debug-menu.api-url-save"
          />
          <Action
            isSecondary
            label={t('debug.apiUrl.clear')}
            onPress={vm.onApiUrlClear}
            testID="debug-menu.api-url-clear"
          />
        </View>
      </Section>

      {ApiSourceControls === null ? null : (
        <Section title={t('debug.apiSource.title')}>
          <ApiSourceControls />
        </Section>
      )}

      <Section title={t('debug.flags.title')}>
        {FLAG_KEYS.map((flag) => (
          <FlagRow flag={flag} key={flag} />
        ))}
        <View style={styles.buttons}>
          <Action
            isSecondary
            label={t('debug.flags.reset')}
            onPress={vm.onResetFlags}
            testID="debug-menu.flags-reset"
          />
        </View>
      </Section>

      <Section title={t('debug.frameRate.title')}>
        <Switch
          label={t('debug.frameRate.show')}
          onValueChange={vm.onShowFrameRate}
          testID="debug-menu.frame-rate"
          value={vm.isFrameRateShown}
        />
        <Text color="textSecondary" variant="caption">
          {t('debug.frameRate.hint')}
        </Text>
      </Section>

      <Section title={t('debug.networkLog.title')}>
        <Text color="textSecondary" variant="caption">
          {t('debug.networkLog.hint')}
        </Text>
        <Text color="textSecondary" variant="caption">
          {t('debug.shake.hint')}
        </Text>
        <View style={styles.buttons}>
          <Action
            label={t('debug.networkLog.open')}
            onPress={vm.onOpenNetworkLog}
            testID="debug-menu.network-log"
          />
        </View>
      </Section>

      {isCrashReportingConfigured() ? (
        <Section title={t('debug.crash.title')}>
          <Text color="textSecondary" variant="caption">
            {t('debug.crash.hint')}
          </Text>
          <View style={styles.buttons}>
            <Action
              label={t('debug.crash.send')}
              onPress={vm.onSendTestError}
              testID="debug-menu.send-test-error"
            />
          </View>
        </Section>
      ) : null}

      <Section title={t('debug.data.title')}>
        <View style={styles.buttons}>
          <Action
            label={t('debug.data.clearStorage')}
            onPress={vm.onClearStorage}
            testID="debug-menu.clear-storage"
          />
          <Action
            label={t('debug.data.clearQueryCache')}
            onPress={vm.onClearQueryCache}
            testID="debug-menu.clear-query-cache"
          />
          <Action
            label={t('debug.data.clearTokens')}
            onPress={vm.onClearTokens}
            testID="debug-menu.clear-tokens"
          />
        </View>
        {vm.doneMessage === '' ? null : (
          <Text color="success" variant="label">
            {vm.doneMessage}
          </Text>
        )}
      </Section>
      {/* @tempo-feature:dynamic-forms:start */}

      <Section title={t('debug.forms.title')}>
        <Text color="textSecondary" variant="caption">
          {t('debug.forms.hint')}
        </Text>
        <View style={styles.buttons}>
          <Action
            label={t('debug.forms.openCode')}
            onPress={vm.onOpenCodeForm}
            testID="debug-menu.dynamic-form-code"
          />
          <Action
            label={t('debug.forms.openJson')}
            onPress={vm.onOpenJsonForm}
            testID="debug-menu.dynamic-form-json"
          />
        </View>
      </Section>
      {/* @tempo-feature:dynamic-forms:end */}
      {/* @tempo-feature:storybook:start */}

      <Section title={t('debug.components.title')}>
        <Text color="textSecondary" variant="caption">
          {t('debug.components.hint')}
        </Text>
        <View style={styles.buttons}>
          <Action
            label={t('debug.components.open')}
            onPress={vm.onOpenComponents}
            testID="debug.open-components"
          />
        </View>
      </Section>
      {/* @tempo-feature:storybook:end */}

      <Section title={t('debug.pushToken.title')}>
        <Text color="textSecondary" variant="caption">
          {t('debug.pushToken.placeholder')}
        </Text>
      </Section>
    </Screen>
  );
}
