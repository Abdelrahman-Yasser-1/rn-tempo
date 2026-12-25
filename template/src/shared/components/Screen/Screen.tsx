import { ScrollView, StatusBar, View } from 'react-native';
import { KeyboardAvoidingView, KeyboardAwareScrollView } from 'react-native-keyboard-controller';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useUnistyles } from 'react-native-unistyles';

import { styles } from './styles';
import type { ScreenProps, ScreenStatusBarStyle } from './types';
import { useScreen } from './useScreen';

const DEFAULT_EDGES = ['top', 'bottom'] as const;

const barStyleFor = (
  statusBarStyle: ScreenStatusBarStyle,
  themeName: 'light' | 'dark',
): 'light-content' | 'dark-content' => {
  const autoStyle = themeName === 'dark' ? 'light' : 'dark';
  const resolved = statusBarStyle === 'auto' ? autoStyle : statusBarStyle;
  return resolved === 'light' ? 'light-content' : 'dark-content';
};

/**
 * Screen container: safe-area insets, fixed or scrolling content, a header that stays in place,
 * keyboard avoidance, status bar. Scrolling content passes under the tab bar and the system's
 * gesture area, and its end can be scrolled clear of them.
 */
export function Screen({
  preset = 'fixed',
  safeAreaEdges = DEFAULT_EDGES,
  keyboardAware: isKeyboardAware = false,
  statusBarStyle = 'auto',
  padding = 'none',
  contentContainerStyle,
  header,
  testID,
  children,
}: ScreenProps) {
  const { theme } = useUnistyles();
  const { edges, isHeaderFloating, headerHeight, onHeaderLayout, insets, indicatorInsets } =
    useScreen({ preset, hasHeader: header !== undefined, safeAreaEdges });

  const outerContent = styles.scrollOuter(insets);
  const innerContent = (
    <View
      style={[
        styles.scrollContent(padding),
        header !== undefined && styles.belowHeader,
        contentContainerStyle,
      ]}
    >
      {children}
    </View>
  );
  // A scrolling keyboard-aware screen scrolls the focused field into view itself; the library
  // view below it would only shrink the scroll area a second time.
  const isKeyboardScroll = isKeyboardAware && preset === 'scroll';

  const renderScroll = () =>
    isKeyboardScroll ? (
      <KeyboardAwareScrollView
        keyboardShouldPersistTaps="handled"
        bottomOffset={theme.spacing.xl}
        scrollIndicatorInsets={indicatorInsets}
        contentContainerStyle={outerContent}
      >
        {innerContent}
      </KeyboardAwareScrollView>
    ) : (
      <ScrollView
        keyboardShouldPersistTaps="handled"
        scrollIndicatorInsets={indicatorInsets}
        contentContainerStyle={outerContent}
      >
        {innerContent}
      </ScrollView>
    );

  const body =
    preset === 'scroll' ? (
      renderScroll()
    ) : (
      <View style={[styles.flex, styles.content(padding), contentContainerStyle]}>{children}</View>
    );

  return (
    <SafeAreaView testID={testID} edges={edges} style={styles.root}>
      <StatusBar barStyle={barStyleFor(statusBarStyle, theme.name)} />
      {header !== undefined && (
        <View
          pointerEvents="box-none"
          style={isHeaderFloating ? styles.floatingHeader(insets.safeTop, headerHeight) : undefined}
        >
          <View onLayout={onHeaderLayout}>{header}</View>
        </View>
      )}
      {isKeyboardAware && !isKeyboardScroll ? (
        <KeyboardAvoidingView
          style={styles.flex}
          behavior="padding"
          keyboardVerticalOffset={theme.spacing.none}
        >
          {body}
        </KeyboardAvoidingView>
      ) : (
        body
      )}
    </SafeAreaView>
  );
}
