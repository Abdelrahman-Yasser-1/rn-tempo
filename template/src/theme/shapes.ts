/** What a corner belongs to. A style names the role; the platform decides how round it is. */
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
  | 'sheet'
  | 'dialog';

export type Shapes = Readonly<Record<ShapeRole, number>>;

const FULL = 9999;

/** Measured on iOS 26. The rows of a group touch, so only the group is round. */
const iosShapes: Shapes = {
  control: FULL,
  field: 14,
  chip: FULL,
  check: 6,
  group: 26,
  row: 0,
  card: 26,
  media: 12,
  tile: 8,
  sheet: 34,
  dialog: 34,
};

/** From Material Components 1.14. The rows of a group stand apart, nearly square on the inside. */
const androidShapes: Shapes = {
  control: FULL,
  field: 12,
  chip: 8,
  check: 4,
  group: 16,
  row: 4,
  card: 16,
  media: 12,
  tile: FULL,
  sheet: 28,
  dialog: 28,
};

/** The corners of a platform. Everything that is not an iPhone gets the ones of Android. */
export const shapesFor = (platform: string): Shapes =>
  platform === 'ios' ? iosShapes : androidShapes;
