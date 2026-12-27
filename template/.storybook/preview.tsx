import '@theme/unistyles';
import './preview.css';

import type { Decorator, Preview } from '@storybook/react-native-web-vite';
import { useEffect, type ComponentType } from 'react';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { StyleSheet } from 'react-native-unistyles';

import { PreviewTile } from '@features/component-preview/components/PreviewTile';
import { i18n, initI18nInstance } from '@services/i18n/i18n';
import { getNativeName, SUPPORTED_LANGUAGES, type Language } from '@services/i18n/languages';
import { initStorage } from '@services/storage/storage';
import { Box, SheetProvider } from '@shared/components';
import {
  appThemes,
  FONT_SCALES,
  previewFontScale,
  previewTheme,
  type FontScale,
  type ThemeKey,
} from '@theme/index';

const THEMES = Object.keys(appThemes) as ThemeKey[];

type StoryView = 'one' | 'themes' | 'languages';
type Choices = Readonly<{
  view: StoryView;
  theme: ThemeKey;
  language: Language;
  textSize: string;
}>;
type StoryFrameProps = Choices & Readonly<{ Story: ComponentType; isPage: boolean }>;

/** A story the way the bar asks for it, in tiles as wide as a phone. */
function StoryFrame({ Story, isPage, view, theme, language, textSize }: StoryFrameProps) {
  useEffect(() => {
    previewTheme(theme);
    previewFontScale(Number(textSize) as FontScale);
    // A sheet is drawn outside the tile and asks the app for its texts.
    void i18n.changeLanguage(language);
  }, [theme, textSize, language]);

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
    <SafeAreaProvider>
      <SheetProvider>
        <Box bg="background" style={styles.page}>
          {tiles.map((tile) => (
            <Box key={tile.key} style={styles.phone}>
              <PreviewTile
                theme={tile.theme}
                language={tile.language}
                caption={tile.caption}
                isPage={isPage}
              >
                <Story />
              </PreviewTile>
            </Box>
          ))}
        </Box>
      </SheetProvider>
    </SafeAreaProvider>
  );
}

const withStoryFrame: Decorator = (story, { globals, parameters }) => (
  <StoryFrame {...(globals as Choices)} Story={story} isPage={parameters.layout === 'fullscreen'} />
);

const styles = StyleSheet.create((theme) => ({
  page: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'flex-start',
    gap: theme.spacing.md,
    flexGrow: 1,
    alignContent: 'flex-start',
    padding: theme.spacing.md,
  },
  phone: { width: 375, maxWidth: '100%' },
}));

const preview: Preview = {
  decorators: [withStoryFrame],
  globalTypes: {
    view: {
      toolbar: {
        title: 'View',
        icon: 'grid',
        items: [
          { value: 'one', title: 'One' },
          { value: 'themes', title: 'All themes' },
          { value: 'languages', title: 'All languages' },
        ],
        dynamicTitle: true,
      },
    },
    theme: { toolbar: { title: 'Theme', icon: 'paintbrush', items: THEMES, dynamicTitle: true } },
    language: {
      toolbar: {
        title: 'Language',
        icon: 'globe',
        items: SUPPORTED_LANGUAGES.map((value) => ({ value, title: getNativeName(value) })),
        dynamicTitle: true,
      },
    },
    textSize: {
      toolbar: {
        title: 'Text size',
        icon: 'ruler',
        items: FONT_SCALES.map((scale) => ({
          value: String(scale),
          title: `${String(Math.round(scale * 100))}%`,
        })),
        dynamicTitle: true,
      },
    },
  },
  initialGlobals: { view: 'one', theme: 'light', language: 'en', textSize: '1' },
  loaders: [
    async () => {
      await initStorage();
      if (!i18n.isInitialized) {
        await initI18nInstance('en');
      }
      return {};
    },
  ],
};

export default preview;
