import { useTranslation } from 'react-i18next';

import { Header, InlineMessage, Radio, RadioGroup, Screen, Switch, Text } from '@shared/components';

import { styles } from './styles';
import { useAppLockScreen } from './useAppLockScreen';

export function AppLockScreen() {
  const { t } = useTranslation('app-lock');
  const vm = useAppLockScreen();

  const optionNames = {
    0: t('lockAfter.now'),
    60: t('lockAfter.oneMinute'),
    300: t('lockAfter.fiveMinutes'),
    900: t('lockAfter.fifteenMinutes'),
  };

  return (
    <Screen
      preset="scroll"
      contentContainerStyle={styles.content}
      header={<Header title={t('title')} onBack={vm.onBack} testID="app-lock.header" />}
      testID="app-lock-screen"
    >
      <Switch
        value={vm.isOn}
        onValueChange={vm.onToggle}
        disabled={vm.isAsking}
        label={t('switch')}
        testID="app-lock.switch"
      />
      <Text color="textSecondary">{t('description')}</Text>
      {vm.hasNoScreenLock && (
        <InlineMessage variant="warning" title={t('noScreenLock')} testID="app-lock.message" />
      )}
      {vm.isOn && (
        <RadioGroup
          value={vm.lockAfter}
          onChange={vm.onLockAfter}
          accessibilityLabel={t('lockAfter.title')}
          testID="app-lock.after"
        >
          <Text variant="bodyStrong">{t('lockAfter.title')}</Text>
          {vm.options.map((option) => (
            <Radio
              key={option}
              value={String(option)}
              label={optionNames[option]}
              testID={`app-lock.after-${String(option)}`}
            />
          ))}
        </RadioGroup>
      )}
    </Screen>
  );
}
