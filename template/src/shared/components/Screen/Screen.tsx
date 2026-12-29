import { StatusBar, View } from 'react-native';
import { KeyboardAvoidingView, KeyboardAwareScrollView } from 'react-native-keyboard-controller';
import Animated from 'react-native-reanimated';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useUnistyles } from 'react-native-unistyles';

import { ScreenFooter } from '@shared/components/ScreenFooter';
import { Text } from '@shared/components/Text';
import { MIN_TOUCH_TARGET } from '@shared/constants/touch';
import { FIELD_HEIGHT } from '@theme/fieldFrame';
import type { AppTheme } from '@theme/tokens';

import { styles } from './styles';
import type { ScreenProps, ScreenStatusBarStyle } from './types';
import { LargeTitleContext, useScreen } from './useScreen';

const DEFAULT_EDGES = ['top', 'bottom'] as const;

/** From the line of text in use to the end of the field below it, so nobody has to look for that one. */
const nextField = ({ spacing, typography }: AppTheme): number =>
  spacing.gutter +
  spacing.lg +
  typography.label.lineHeight +
  FIELD_HEIGHT +
  spacing.md +
  spacing.xxs;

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
  largeTitle,
  header,
  footer,
  underHeader: isUnderHeader = false,
  testID,
  children,
}: ScreenProps) {
  const { theme } = useUnistyles();
  const vm = useScreen({
    preset,
    hasHeader: header !== undefined,
    hasFooter: footer !== undefined,
    isUnderHeader,
    hasLargeTitle: largeTitle !== undefined,
    safeAreaEdges,
  });
  const { edges, isHeaderFloating, headerHeight, onHeaderLayout, insets, indicatorInsets } = vm;
  const suffix = (part: string) => (testID ? `${testID}.${part}` : undefined);

  const outerContent = styles.scrollOuter(insets);
  const largeTitleNode = largeTitle !== undefined && (
    <Animated.View style={[styles.largeTitle, vm.largeTitleStyle]}>
      <Text
        testID={suffix('title')}
        variant="display"
        accessibilityRole="header"
        onLayout={vm.onLargeTitleLayout}
      >
        {largeTitle}
      </Text>
    </Animated.View>
  );
  const innerContent = (
    <View
      style={[
        styles.scrollContent(padding),
        header !== undefined && !isUnderHeader && styles.belowHeader,
        contentContainerStyle,
      ]}
    >
      {largeTitleNode}
      {children}
    </View>
  );
  // A scrolling keyboard-aware screen scrolls the focused field into view itself; the library
  // view below it would only shrink the scroll area a second time.
  const isKeyboardScroll = isKeyboardAware && preset === 'scroll';

  const renderScroll = () =>
    isKeyboardScroll ? (
      <KeyboardAwareScrollView
        testID={suffix('scroll')}
        keyboardShouldPersistTaps="handled"
        keyboardDismissMode="interactive"
        // Counted from the line of text in use. What follows its field, an error or the button of
        // the form, should stay in sight.
        bottomOffset={
          footer === undefined
            ? theme.spacing.md + MIN_TOUCH_TARGET + theme.spacing.xl
            : nextField(theme) + vm.footer.size.main
        }
        extraKeyboardSpace={-vm.footer.size.below}
        scrollIndicatorInsets={indicatorInsets}
        contentContainerStyle={outerContent}
      >
        {innerContent}
      </KeyboardAwareScrollView>
    ) : (
      <Animated.ScrollView
        testID={suffix('scroll')}
        onScroll={vm.onScroll}
        keyboardShouldPersistTaps="handled"
        keyboardDismissMode="interactive"
        scrollIndicatorInsets={indicatorInsets}
        contentContainerStyle={outerContent}
      >
        {innerContent}
      </Animated.ScrollView>
    );

  const body =
    preset === 'scroll' ? (
      renderScroll()
    ) : (
      <View style={[styles.flex, styles.content(padding), contentContainerStyle]}>{children}</View>
    );

  return (
    <SafeAreaView
      testID={testID}
      edges={edges}
      // This view is not one of Unistyles, so a `ScopedTheme` reaches it only through the hook.
      style={[
        styles.root,
        { backgroundColor: theme.colors.background, paddingBottom: vm.fixedBottom },
      ]}
    >
      <StatusBar barStyle={barStyleFor(statusBarStyle, theme.name)} />
      {header !== undefined && (
        <View
          pointerEvents="box-none"
          style={isHeaderFloating ? styles.floatingHeader(insets.safeTop) : undefined}
        >
          {isHeaderFloating && (
            <Animated.View
              testID={suffix('header-ground')}
              pointerEvents="none"
              style={[styles.headerGround(insets.safeTop, headerHeight), vm.headerGroundStyle]}
            />
          )}
          <View onLayout={onHeaderLayout}>
            <LargeTitleContext value={largeTitle === undefined ? null : vm.largeTitle}>
              {header}
            </LargeTitleContext>
          </View>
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
      {footer !== undefined && (
        <ScreenFooter
          {...vm.footer}
          more={footer.more}
          padding={padding === 'none' ? 'gutter' : padding}
          testID={suffix('footer')}
        >
          {footer.main}
        </ScreenFooter>
      )}
    </SafeAreaView>
  );
}
