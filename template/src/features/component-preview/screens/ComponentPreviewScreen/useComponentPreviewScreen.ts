import { useNavigation, useRoute, type RouteProp } from '@react-navigation/native';
import { useEffect, useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';

import { openStories } from '@features/component-preview/utils/stories';
import { describeStoryFile, readExamples } from '@features/component-preview/utils/storyReader';
import type { RootStackParamList } from '@navigation/types';
import {
  getNativeName,
  isRtlLanguage,
  languageFromTag,
  SUPPORTED_LANGUAGES,
  type Language,
} from '@services/i18n/languages';
import {
  appThemes,
  endPreview,
  FONT_SCALES,
  previewFontScale,
  previewTheme,
  themeKey,
  useAppTheme,
  type FontScale,
  type ThemeKey,
} from '@theme/index';

export type PreviewView = 'one' | 'themes' | 'languages';

const THEMES = Object.keys(appThemes) as ThemeKey[];

/** Logic of the page of one component: which example, in which themes and languages. */
export function useComponentPreviewScreen() {
  const navigation = useNavigation();
  const { path } = useRoute<RouteProp<RootStackParamList, 'ComponentPreview'>>().params;
  const { t, i18n } = useTranslation('app');
  const app = useAppTheme();
  const appLanguage = languageFromTag(i18n.language);

  const examples = useMemo(() => {
    const stories = openStories();
    return stories?.paths.includes(path) === true ? readExamples(stories.load(path)) : [];
  }, [path]);
  const [exampleId, setExampleId] = useState<string>();
  const [view, setView] = useState<PreviewView>('one');
  const [theme, setTheme] = useState<ThemeKey>(() => themeKey(app.palette, app.theme.name));
  const [language, setLanguage] = useState<Language>(appLanguage);
  const [fontScale, setFontScale] = useState<FontScale>(app.fontScale);

  // The page shows the theme and the size itself, so everything in the example is as in the app.
  useEffect(() => endPreview, []);

  const showTheme = (next: ThemeKey) => {
    setTheme(next);
    previewTheme(next);
  };

  // Only the view of all themes needs a theme for each tile.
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

  return {
    name: describeStoryFile(path).name,
    examples,
    example: examples.find(({ id }) => id === exampleId) ?? examples[0],
    onExampleChange: setExampleId,
    view,
    views: [
      { key: 'one', label: t('debug.components.view.one') },
      { key: 'themes', label: t('debug.components.view.themes') },
      { key: 'languages', label: t('debug.components.view.languages') },
    ],
    onViewChange: (next: string) => {
      setView(next as PreviewView);
    },
    theme,
    isDark: appThemes[theme].name === 'dark',
    themes: THEMES,
    onThemeChange: showTheme,
    language,
    languages: SUPPORTED_LANGUAGES.map((code) => ({ code, label: getNativeName(code) })),
    onLanguageChange: setLanguage,
    fontScale: String(fontScale),
    fontScales: FONT_SCALES.map((scale) => ({
      key: String(scale),
      label: `${String(Math.round(scale * 100))}%`,
    })),
    onFontScaleChange: (next: string) => {
      const scale = Number(next) as FontScale;
      setFontScale(scale);
      previewFontScale(scale);
    },
    tiles,
    isNoteShown: tiles.some((tile) => isRtlLanguage(tile.language) !== isRtlLanguage(appLanguage)),
    onOpenTile: (tile: Readonly<{ theme?: ThemeKey; language: Language }>) => {
      if (tile.theme !== undefined) {
        showTheme(tile.theme);
      }
      setLanguage(tile.language);
      setView('one');
    },
    onBack: () => {
      navigation.goBack();
    },
  };
}
