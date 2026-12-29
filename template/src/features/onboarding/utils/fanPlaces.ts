import type { ColorTokens } from '@theme/tokens';

export type FanPlace = Readonly<{
  id: string;
  start: number;
  top: number;
  width: number;
  height: number;
  /** In degrees, with the clock. */
  turn: number;
  background: keyof ColorTokens;
  content: keyof ColorTokens;
}>;

/** The drawing is made on a canvas of this size, then scaled to the room that is left. */
export const CANVAS = { width: 390, height: 370 } as const;

const SMALL = { width: 158, height: 108 } as const;

/**
 * Where the five cards lie, from the lowest to the one on top. A colour of `content` is one that
 * can be read on its `background` in both themes.
 */
export const PLACES = [
  {
    id: 'a',
    start: 22,
    top: 40,
    turn: -9,
    background: 'surface',
    content: 'textPrimary',
    ...SMALL,
  },
  { id: 'b', start: 206, top: 22, turn: 7, background: 'spark', content: 'onWarning', ...SMALL },
  { id: 'c', start: 18, top: 224, turn: 6, background: 'accent', content: 'textInverse', ...SMALL },
  {
    id: 'd',
    start: 214,
    top: 232,
    turn: -7,
    background: 'surface',
    content: 'textPrimary',
    ...SMALL,
  },
  {
    id: 'top',
    start: 84,
    top: 116,
    width: 222,
    height: 142,
    turn: -3,
    background: 'primary',
    content: 'onPrimary',
  },
] as const satisfies readonly FanPlace[];
