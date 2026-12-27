import { RIPPLE_SIZE, rippleShape } from './rippleShape';

const BOX = { pageX: 20, pageY: 100, width: 200, height: 40 };

describe('rippleShape', () => {
  it('AC-4: starts under the finger', () => {
    expect(rippleShape(BOX, { x: 70, y: 110 })).toMatchObject({ x: -50, y: -10 });
  });

  it('AC-4: grows until it covers the farthest corner', () => {
    const { scale } = rippleShape(BOX, { x: 20, y: 100 });
    expect((RIPPLE_SIZE / 2) * scale).toBeCloseTo(Math.hypot(200, 40));
  });

  it('AC-4: starts at the edge when the finger is beside the control', () => {
    expect(rippleShape(BOX, { x: 12, y: 150 })).toMatchObject({ x: -100, y: 20 });
  });

  it('AC-4: starts in the middle without a finger, as with a keyboard', () => {
    expect(rippleShape(BOX, null)).toMatchObject({ x: 0, y: 0 });
  });
});
