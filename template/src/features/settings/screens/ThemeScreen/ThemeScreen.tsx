import { useTranslation } from 'react-i18next';
import { View } from 'react-native';

import { PalettePicker } from '@features/settings/components/PalettePicker';
import { THEME_OPTIONS } from '@features/settings/constants';
import { Header, Screen, SegmentedControl, Text } from '@shared/components';
import type { ThemePalette } from '@theme/index';
import { useRemoteThemeNames } from '@theme/index'; // @tempo-feature:remote-themes

import { styles } from './styles';
import { useThemeScreen } from './useThemeScreen';

export function ThemeScreen() {
  const { t } = useTranslation('settings');
  const vm = useThemeScreen();
  // @tempo-feature:remote-themes:start
  const { i18n } = useTranslation();
  const remoteNames = useRemoteThemeNames(i18n.language);
  // @tempo-feature:remote-themes:end

  const themeNames = { system: t('theme.system'), light: t('theme.light'), dark: t('theme.dark') };
  const paletteNames: Partial<Record<ThemePalette, string>> = {
    default: t('theme.palette.default'),
    sapphire: t('theme.palette.sapphire'),
    amber: t('theme.palette.amber'),
    orchid: t('theme.palette.orchid'),
    ...remoteNames, // @tempo-feature:remote-themes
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
          options={(Object.entries(paletteNames) as [ThemePalette, string][]).map(
            ([palette, name]) => ({ palette, name }),
          )}
          value={vm.palette}
          mode={vm.themeMode}
          onChange={vm.onPaletteChange}
          testID="theme.palette"
        />
      </View>
    </Screen>
  );
}
