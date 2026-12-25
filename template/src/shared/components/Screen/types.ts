import type { ReactNode } from 'react';
import type { StyleProp, ViewStyle } from 'react-native';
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
  /** Stays in place above scrolling content, normally a `Header`. */
  header?: ReactNode;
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
