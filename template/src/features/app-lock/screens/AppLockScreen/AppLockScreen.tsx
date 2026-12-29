import { useTranslation } from 'react-i18next';
import { View } from 'react-native';

import {
  Header,
  InlineMessage,
  ListGroup,
  ListGroupRow,
  Radio,
  RadioGroup,
  Screen,
  Switch,
} from '@shared/components';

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
      <ListGroup note={t('description')}>
        <ListGroupRow>
          <Switch
            value={vm.isOn}
            onValueChange={vm.onToggle}
            disabled={vm.isAsking}
            label={t('switch')}
            testID="app-lock.switch"
          />
        </ListGroupRow>
      </ListGroup>
      {vm.hasFailed && (
        <View style={styles.message}>
          <InlineMessage variant="warning" title={t('failed')} testID="app-lock.failed" />
        </View>
      )}
      {vm.hasNoScreenLock && (
        <View style={styles.message}>
          <InlineMessage variant="warning" title={t('noScreenLock')} testID="app-lock.message" />
        </View>
      )}
      {vm.isOn && (
        <RadioGroup
          value={vm.lockAfter}
          onChange={vm.onLockAfter}
          accessibilityLabel={t('lockAfter.title')}
          testID="app-lock.after"
        >
          <ListGroup title={t('lockAfter.title')}>
            {vm.options.map((option) => (
              <ListGroupRow key={option}>
                <Radio
                  value={String(option)}
                  label={optionNames[option]}
                  testID={`app-lock.after-${String(option)}`}
                />
              </ListGroupRow>
            ))}
          </ListGroup>
        </RadioGroup>
      )}
    </Screen>
  );
}
