const HEIGHT = 428;
const CORNER = 40;
/** On a small phone, or one that lies on its side, the name of the item stays in sight. */
const MAX_PART = 0.5;

/** The large picture at the top of an item: from edge to edge, round only at the bottom. */
export function pictureFrame({ height }: Readonly<{ height: number }>) {
  return {
    height: Math.min(HEIGHT, height * MAX_PART),
    overflow: 'hidden',
    borderBottomStartRadius: CORNER,
    borderBottomEndRadius: CORNER,
  } as const;
}
