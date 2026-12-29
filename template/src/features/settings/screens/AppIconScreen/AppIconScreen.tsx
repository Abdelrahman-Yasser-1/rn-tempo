import { useTranslation } from 'react-i18next';
import { Platform, type ImageRequireSource } from 'react-native';

import { Header, Image, Radio, RadioGroup, Screen, Text } from '@shared/components';

import { styles } from './styles';
import { useAppIconScreen } from './useAppIconScreen';

/* eslint-disable @typescript-eslint/no-require-imports -- Metro resolves bundled PNGs from static require calls, as in the image registry. */
const previews = {
  default: require('@assets/icons-source/previews/default.png') as ImageRequireSource,
  sapphire: require('@assets/icons-source/previews/sapphire.png') as ImageRequireSource,
  amber: require('@assets/icons-source/previews/amber.png') as ImageRequireSource,
  orchid: require('@assets/icons-source/previews/orchid.png') as ImageRequireSource,
};
/* eslint-enable @typescript-eslint/no-require-imports -- end of bundled PNG imports */

const PREVIEW = 40;

export function AppIconScreen() {
  const { t } = useTranslation('settings');
  const vm = useAppIconScreen();

  return (
    <Screen
      preset="scroll"
      contentContainerStyle={styles.content}
      header={<Header title={t('appIcon.title')} onBack={vm.onBack} testID="app-icon.header" />}
      testID="app-icon-screen"
    >
      {vm.isSupported ? (
        <>
          <RadioGroup
            value={vm.value}
            onChange={vm.onChange}
            disabled={vm.disabled}
            accessibilityLabel={t('appIcon.title')}
            testID="app-icon.group"
          >
            {vm.options.map((name) => (
              <Radio
                key={name}
                value={name}
                label={vm.names[name]}
                leading={
                  <Image
                    source={previews[name]}
                    width={PREVIEW}
                    height={PREVIEW}
                    radius="md"
                    testID={`app-icon.preview-${name}`}
                  />
                }
                testID={`app-icon.option-${name}`}
              />
            ))}
          </RadioGroup>
          {Platform.OS === 'android' && (
            <Text variant="bodySmall" color="textSecondary">
              {t('appIcon.androidNote')}
            </Text>
          )}
        </>
      ) : (
        <Text>{t('appIcon.unsupported')}</Text>
      )}
    </Screen>
  );
}
