import { paintAnimation } from './paintAnimation';

const file = {
  layers: [
    {
      nm: 'primary',
      shapes: [
        { ty: 'fl', nm: 'primary', c: { a: 0, k: [0, 0, 0, 1] } },
        { ty: 'st', nm: 'brandTile', c: { a: 0, k: [0.5, 0.5, 0.5, 1] } },
      ],
    },
  ],
};

type Paint = { nm: string; c: { k: number[] } };

const isPaint = (node: object): node is Paint =>
  'ty' in node && (node.ty === 'fl' || node.ty === 'st');

/** Every fill and stroke in a file, however deep. */
function paints(node: unknown): Paint[] {
  if (Array.isArray(node)) {
    return node.flatMap(paints);
  }
  if (typeof node !== 'object' || node === null) {
    return [];
  }
  return [...(isPaint(node) ? [node] : []), ...Object.values(node).flatMap(paints)];
}

describe('paintAnimation', () => {
  it('AC-17: gives a fill the colour of the theme that it is named after', () => {
    const [fill, tile] = paints(paintAnimation(file, { primary: '#1B8354' }));
    expect(fill?.c.k).toEqual([27 / 255, 131 / 255, 84 / 255, 1]);
    expect(tile?.c.k).toEqual([0.5, 0.5, 0.5, 1]);
  });

  it('AC-17: leaves the file itself as it is', () => {
    paintAnimation(file, { primary: '#FFFFFF' });
    expect(paints(file)[0]?.c.k).toEqual([0, 0, 0, 1]);
  });
});
