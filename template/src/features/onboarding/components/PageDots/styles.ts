import { StyleSheet } from 'react-native-unistyles';

import { px } from '@theme/index';

const DOT = 8;
const PILL = 24;

/** From the middle of one dot to the next: the pill covers its dot and leaves room around it. */
export const DOT_PITCH = PILL;

export const styles = StyleSheet.create((theme) => ({
  dots: {
    flexDirection: 'row',
    alignSelf: 'center',
  },
  page: {
    width: px(DOT_PITCH),
    alignItems: 'center',
  },
  dot: {
    width: px(DOT),
    height: px(DOT),
    borderRadius: px(DOT / 2),
    backgroundColor: theme.colors.border,
  },
  pill: {
    position: 'absolute',
    start: 0,
    top: 0,
    width: px(PILL),
    height: px(DOT),
    borderRadius: px(DOT / 2),
    backgroundColor: theme.colors.primary,
  },
}));
