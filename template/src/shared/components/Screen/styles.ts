import { StyleSheet } from 'react-native-unistyles';

import type { SpacingKey } from '@theme/tokens';

/** Where the title ends in the height of a header. */
const TITLE_END = 0.7;

export const styles = StyleSheet.create((theme) => ({
  root: {
    flex: 1,
  },
  flex: {
    flex: 1,
  },
  content: (padding: SpacingKey) => ({
    padding: theme.spacing[padding],
  }),
  scrollOuter: ({ top, bottom }: Readonly<{ top: number; bottom: number }>) => ({
    flexGrow: 1,
    paddingTop: top,
    paddingBottom: bottom,
  }),
  belowHeader: {
    marginTop: theme.spacing.md,
  },
  largeTitle: {
    paddingHorizontal: theme.spacing.gutter,
  },
  floatingHeader: (safeTop: number) => ({
    position: 'absolute',
    top: 0,
    start: 0,
    end: 0,
    zIndex: theme.zIndex.sticky,
    paddingTop: safeTop,
  }),
  // Content fades out before it reaches the title, which stays readable while things pass.
  headerGround: (safeTop: number, headerHeight: number) => ({
    position: 'absolute',
    top: 0,
    bottom: 0,
    start: 0,
    end: 0,
    backgroundImage: `linear-gradient(to bottom, ${theme.colors.background} ${String(safeTop + headerHeight * TITLE_END)}px, ${theme.colors.background}00 100%)`,
  }),
  scrollContent: (padding: SpacingKey) => ({
    flexGrow: 1,
    padding: theme.spacing[padding],
  }),
}));
