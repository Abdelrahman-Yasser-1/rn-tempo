import type { ReactNode } from 'react';
import type { StyleProp, ViewStyle } from 'react-native';
import type { SharedValue } from 'react-native-reanimated';
import type { Edge } from 'react-native-safe-area-context';

import type { SpacingKey } from '@theme/tokens';

export type ScreenPreset = 'fixed' | 'scroll' | 'list';
export type ScreenStatusBarStyle = 'auto' | 'light' | 'dark';

export type ScreenProps = Readonly<{
  /**
   * `fixed` lays children out in a plain View, `scroll` wraps them in a ScrollView. `list` is a
   * plain View that reaches the bottom of the screen, for a `PaginatedList`, which keeps its own
   * last row clear.
   */
  preset?: ScreenPreset;
  /**
   * Title of the first screen of a tab, large above scrolling content (`preset="scroll"`). The title
   * of the `Header` shows once this one has gone under it.
   */
  largeTitle?: string;
  /** Stays in place above scrolling content, normally a `Header`. */
  header?: ReactNode;
  /**
   * Buttons that stay at the bottom of scrolling content. With `keyboardAware`, `main` moves above
   * the keyboard and `more` goes behind it.
   */
  footer?: Readonly<{ main: ReactNode; more?: ReactNode }>;
  /**
   * Scrolling content starts at the very top, behind the header and the status bar, for a picture.
   * The header needs `variant="transparent"`. A ground fades in behind it when the page scrolls.
   */
  underHeader?: boolean;
  /** Safe-area edges to inset; defaults to top and bottom. */
  safeAreaEdges?: readonly Edge[];
  /** Keeps the focused field above the keyboard: a keyboard-aware scroll view, or a padded view. */
  keyboardAware?: boolean;
  /** `auto` picks light or dark content from the active theme. */
  statusBarStyle?: ScreenStatusBarStyle;
  /** Inner padding as a spacing token. */
  padding?: SpacingKey;
  /** Style for the content (the ScrollView content container when scrolling). */
  contentContainerStyle?: StyleProp<ViewStyle>;
  /** Screen root testID, `<screen-kebab>-screen` (C14). */
  testID?: string;
  children?: ReactNode;
}>;

/** What a `Header` needs to show its title once the large one is gone. */
export type LargeTitle = Readonly<{
  scrollY: SharedValue<number>;
  /** Height of the large title. */
  height: SharedValue<number>;
}>;
