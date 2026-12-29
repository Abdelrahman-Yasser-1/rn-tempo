/** What a corner belongs to. A style names the role, never a number. */
export type ShapeRole =
  | 'control'
  | 'field'
  | 'chip'
  | 'check'
  | 'group'
  | 'row'
  | 'card'
  | 'media'
  | 'tile'
  | 'hero'
  | 'sheet'
  | 'dialog';

export type Shapes = Readonly<Record<ShapeRole, number>>;

const FULL = 9999;

/**
 * The same on both platforms (ADR-041). A picture lies 8 from the edge of its card, so 20 inside 28
 * keeps the two corners parallel. The rows of a group touch, so only the group is round.
 */
export const shapes: Shapes = {
  control: FULL,
  field: 20,
  chip: FULL,
  check: 8,
  group: 28,
  row: 0,
  card: 28,
  media: 20,
  tile: 24,
  hero: 32,
  sheet: 38,
  dialog: 32,
};
