import type { ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
// eslint-disable-next-line rn-tempo/restricted-syntax -- a tile can hold a <Screen />, and the status bar belongs to the page
import { ScrollView, StatusBar, View } from 'react-native';

import { PreviewTile } from '@features/component-preview/components/PreviewTile';
import {
  Chip,
  EmptyState,
  Header,
  Screen,
  SegmentedControl,
  SheetProvider,
  Text,
} from '@shared/components';

import { styles } from './styles';
import { useComponentPreviewScreen } from './useComponentPreviewScreen';

type ChipRowProps = Readonly<{ label: string; children: ReactNode }>;

function ChipRow({ label, children }: ChipRowProps) {
  return (
    <View style={styles.row}>
      <Text variant="label">{label}</Text>
      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        style={styles.scroller}
        contentContainerStyle={styles.scrollerContent}
      >
        {children}
      </ScrollView>
    </View>
  );
}

/** Development builds only. The examples of one component, in one theme, in all themes or in all languages. */
export function ComponentPreviewScreen() {
  const { t } = useTranslation('app');
  const vm = useComponentPreviewScreen();
  const { example } = vm;

  return (
    // The page is a modal, and the sheets of the app are drawn under it.
    <SheetProvider>
      <Screen
        preset="scroll"
        // An example can have a field, and it is often at the end of the page.
        keyboardAware
        contentContainerStyle={styles.content}
        header={<Header title={vm.name} onBack={vm.onBack} testID="component-preview.header" />}
        testID="component-preview-screen"
      >
        {example === undefined ? (
          <EmptyState title={t('debug.components.empty.title')} />
        ) : (
          <>
            {vm.examples.length > 1 && (
              <View style={styles.chips}>
                {vm.examples.map(({ id, title }) => (
                  <Chip
                    key={id}
                    label={title}
                    selected={id === example.id}
                    onPress={() => {
                      vm.onExampleChange(id);
                    }}
                    testID={`component-preview.example-${id}`}
                  />
                ))}
              </View>
            )}
            <SegmentedControl
              items={vm.views}
              value={vm.view}
              onChange={vm.onViewChange}
              testID="component-preview.view"
            />
            {vm.view !== 'themes' && (
              <ChipRow label={t('debug.components.theme')}>
                {vm.themes.map((name) => (
                  <Chip
                    key={name}
                    label={name}
                    selected={name === vm.theme}
                    onPress={() => {
                      vm.onThemeChange(name);
                    }}
                    testID={`component-preview.theme-${name}`}
                  />
                ))}
              </ChipRow>
            )}
            {vm.view !== 'languages' && (
              <ChipRow label={t('debug.components.language')}>
                {vm.languages.map(({ code, label }) => (
                  <Chip
                    key={code}
                    label={label}
                    selected={code === vm.language}
                    onPress={() => {
                      vm.onLanguageChange(code);
                    }}
                    testID={`component-preview.language-${code}`}
                  />
                ))}
              </ChipRow>
            )}
            <Text variant="label">{t('debug.components.textSize')}</Text>
            <SegmentedControl
              items={vm.fontScales}
              value={vm.fontScale}
              onChange={vm.onFontScaleChange}
              testID="component-preview.text-size"
            />
            {vm.isNoteShown && (
              <Text variant="caption" color="textSecondary">
                {t('debug.components.note')}
              </Text>
            )}
            {vm.tiles.map((tile) => (
              <PreviewTile
                key={`${example.id}-${tile.key}`}
                theme={tile.theme}
                language={tile.language}
                caption={tile.caption}
                onOpen={
                  tile.caption === undefined
                    ? undefined
                    : () => {
                        vm.onOpenTile(tile);
                      }
                }
                isPage={example.isPage}
                testID={`component-preview.tile-${tile.key}`}
              >
                <example.Component {...example.args} />
              </PreviewTile>
            ))}
            {/* The last status bar wins, and a tile can have one. This one comes after every tile. */}
            <StatusBar
              key={`${example.id}-${vm.view}-${vm.theme}`}
              barStyle={vm.isDark ? 'light-content' : 'dark-content'}
            />
          </>
        )}
      </Screen>
    </SheetProvider>
  );
}
