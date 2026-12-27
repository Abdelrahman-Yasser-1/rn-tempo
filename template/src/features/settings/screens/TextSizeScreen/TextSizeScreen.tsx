import { useTranslation } from 'react-i18next';

import { Card, Header, Radio, RadioGroup, Screen, Text } from '@shared/components';

import { styles } from './styles';
import { useTextSizeScreen } from './useTextSizeScreen';

export function TextSizeScreen() {
  const { t } = useTranslation('settings');
  const vm = useTextSizeScreen();

  const sizeNames = {
    small: t('textSize.small'),
    default: t('textSize.default'),
    large: t('textSize.large'),
    extraLarge: t('textSize.extraLarge'),
  };

  return (
    <Screen
      preset="scroll"
      contentContainerStyle={styles.content}
      header={<Header title={t('textSize.title')} onBack={vm.onBack} testID="text-size.header" />}
      testID="text-size-screen"
    >
      <RadioGroup
        value={vm.value}
        onChange={vm.onChange}
        accessibilityLabel={t('textSize.title')}
        testID="text-size.group"
      >
        {vm.options.map((option) => (
          <Radio
            key={option.id}
            value={String(option.scale)}
            label={sizeNames[option.id]}
            testID={`text-size.option-${option.id}`}
          />
        ))}
      </RadioGroup>
      <Card variant="outlined" testID="text-size.preview">
        <Text variant="body">{t('textSize.preview')}</Text>
      </Card>
    </Screen>
  );
}
