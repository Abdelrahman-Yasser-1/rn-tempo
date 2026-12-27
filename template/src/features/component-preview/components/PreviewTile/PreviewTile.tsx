import { useMemo } from 'react';
import { I18nextProvider } from 'react-i18next';
import { Pressable, View } from 'react-native';
import { ScopedTheme } from 'react-native-unistyles';

import { i18n } from '@services/i18n/i18n';
import { isRtlLanguage } from '@services/i18n/languages';
import { ErrorBoundary, Text } from '@shared/components';
import { RtlContext } from '@shared/hooks';

import { styles } from './styles';
import type { PreviewTileProps } from './types';

/**
 * An example with a language of its own, and a theme of its own if it needs one. The rest of the app
 * keeps what the person chose.
 */
export function PreviewTile({
  theme,
  language,
  caption,
  onOpen,
  isPage = false,
  children,
  testID,
}: PreviewTileProps) {
  const ownI18n = useMemo(() => i18n.cloneInstance({ lng: language }), [language]);
  const isRtl = isRtlLanguage(language);

  const example = (
    <ErrorBoundary variant="screen">
      {isPage ? <View style={styles.page}>{children}</View> : children}
    </ErrorBoundary>
  );
  const title = caption !== undefined && (
    <Text variant="caption" color="textSecondary">
      {caption}
    </Text>
  );
  const tile = onOpen ? (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={caption}
      onPress={onOpen}
      style={styles.tile(isRtl)}
      testID={testID}
    >
      {title}
      <View
        pointerEvents="none"
        accessibilityElementsHidden
        importantForAccessibility="no-hide-descendants"
      >
        {example}
      </View>
    </Pressable>
  ) : (
    <View style={styles.tile(isRtl)} testID={testID}>
      {title}
      {example}
    </View>
  );

  return (
    <I18nextProvider i18n={ownI18n}>
      <RtlContext value={isRtl}>
        {theme === undefined ? tile : <ScopedTheme name={theme}>{tile}</ScopedTheme>}
      </RtlContext>
    </I18nextProvider>
  );
}
