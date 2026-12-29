import { useTranslation } from 'react-i18next';
import { View } from 'react-native';

import { PalettePicker } from '@features/settings/components/PalettePicker';
import { THEME_OPTIONS } from '@features/settings/constants';
import { Header, Screen, SegmentedControl, Text } from '@shared/components';
import { PALETTE_NAMES } from '@theme/index';

import { styles } from './styles';
import { useThemeScreen } from './useThemeScreen';

export function ThemeScreen() {
  const { t } = useTranslation('settings');
  const vm = useThemeScreen();

  const themeNames = { system: t('theme.system'), light: t('theme.light'), dark: t('theme.dark') };
  const paletteNames = {
    default: t('theme.palette.default'),
    sapphire: t('theme.palette.sapphire'),
    amber: t('theme.palette.amber'),
    orchid: t('theme.palette.orchid'),
  };

  return (
    <Screen
      preset="scroll"
      contentContainerStyle={styles.content}
      header={<Header title={t('theme.title')} onBack={vm.onBack} testID="theme.header" />}
      testID="theme-screen"
    >
      <View style={styles.section}>
        <Text variant="h3" style={styles.title}>
          {t('theme.mode')}
        </Text>
        <SegmentedControl
          choice
          items={THEME_OPTIONS.map((key) => ({ key, label: themeNames[key] }))}
          value={vm.mode}
          onChange={vm.onChange}
          accessibilityLabel={t('theme.mode')}
          testID="theme.option"
        />
      </View>
      <View style={styles.section}>
        <Text variant="h3" style={styles.title}>
          {t('theme.palette.title')}
        </Text>
        <PalettePicker
          label={t('theme.palette.title')}
          options={PALETTE_NAMES.map((palette) => ({ palette, name: paletteNames[palette] }))}
          value={vm.palette}
          mode={vm.themeMode}
          onChange={vm.onPaletteChange}
          testID="theme.palette"
        />
      </View>
    </Screen>
  );
}
