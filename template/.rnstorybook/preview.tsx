import type { Decorator, Preview } from '@storybook/react-native';
import { useState, type ComponentType } from 'react';
import { ScrollView } from 'react-native';
import { StyleSheet } from 'react-native-unistyles';

import { AppProviders } from '@app/providers/AppProviders';
import { PreviewTile } from '@features/component-preview';
import { i18n } from '@services/i18n/i18n';
import { getNativeName, SUPPORTED_LANGUAGES, type Language } from '@services/i18n/languages';
import { Box, Chip, Row } from '@shared/components';
import { appThemes, FONT_SCALES, PALETTE_NAMES, useAppTheme, type ThemeKey } from '@theme/index';

const VIEWS = ['one', 'themes', 'languages'] as const;
type StoryView = (typeof VIEWS)[number];
const THEMES = Object.keys(appThemes) as ThemeKey[];

type StoryFrameProps = Readonly<{ Story: ComponentType; isPage: boolean }>;

/**
 * The bar above every story. A story has its own language and direction, not those of the app, so
 * both directions can be compared without a restart.
 */
function StoryFrame({ Story, isPage }: StoryFrameProps) {
  const { theme, palette, fontScale, setMode, setPalette, setFontScale } = useAppTheme();
  const [view, setView] = useState<StoryView>('one');
  const [language, setLanguage] = useState<Language>('en');

  const selectLanguage = (next: Language) => {
    // A sheet is drawn outside the story and asks the app for its texts.
    void i18n.changeLanguage(next);
    setLanguage(next);
  };

  const tiles = {
    one: [{ key: 'one', theme: undefined, language, caption: undefined }],
    themes: THEMES.map((name) => ({ key: name, theme: name, language, caption: name })),
    languages: SUPPORTED_LANGUAGES.map((code) => ({
      key: code,
      theme: undefined,
      language: code,
      caption: getNativeName(code),
    })),
  }[view];

  return (
    <Box bg="background" style={styles.page}>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.bar}>
        <Row gap="xs" p="sm">
          {VIEWS.map((name) => (
            <Chip
              key={name}
              label={name}
              selected={view === name}
              onPress={() => {
                setView(name);
              }}
            />
          ))}
          {(['light', 'dark'] as const).map((name) => (
            <Chip
              key={name}
              label={name}
              selected={theme.name === name}
              onPress={() => {
                setMode(name);
              }}
            />
          ))}
          {PALETTE_NAMES.map((name) => (
            <Chip
              key={name}
              label={name}
              selected={palette === name}
              onPress={() => {
                setPalette(name);
              }}
            />
          ))}
        </Row>
      </ScrollView>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.bar}>
        <Row gap="xs" p="sm">
          {SUPPORTED_LANGUAGES.map((code) => (
            <Chip
              key={code}
              label={getNativeName(code)}
              selected={language === code}
              onPress={() => {
                selectLanguage(code);
              }}
            />
          ))}
          {FONT_SCALES.map((scale) => (
            <Chip
              key={scale}
              label={`${String(scale)}x`}
              selected={fontScale === scale}
              onPress={() => {
                setFontScale(scale);
              }}
            />
          ))}
        </Row>
      </ScrollView>
      <ScrollView contentContainerStyle={styles.tiles}>
        {tiles.map((tile) => (
          <PreviewTile
            key={tile.key}
            theme={tile.theme}
            language={tile.language}
            caption={tile.caption}
            isPage={isPage}
          >
            <Story />
          </PreviewTile>
        ))}
      </ScrollView>
    </Box>
  );
}

const withAppProviders: Decorator = (story, { parameters }) => (
  <AppProviders>
    <StoryFrame Story={story} isPage={parameters.layout === 'fullscreen'} />
  </AppProviders>
);

const styles = StyleSheet.create((theme) => ({
  page: { flex: 1 },
  bar: { flexGrow: 0, flexShrink: 0 },
  tiles: { padding: theme.spacing.md, gap: theme.spacing.md },
}));

const preview: Preview = {
  decorators: [withAppProviders],
  parameters: {
    controls: {
      matchers: {
        color: /(background|color)$/i,
        date: /Date$/,
      },
    },
  },
};

// eslint-disable-next-line import-x/no-default-export -- Storybook loads this file through its default export
export default preview;
