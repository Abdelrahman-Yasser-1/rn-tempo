type Box = Readonly<{ pageX: number; pageY: number; width: number; height: number }>;
type Point = Readonly<{ x: number; y: number }>;

/** Width of the circle before it grows. */
export const RIPPLE_SIZE = 100;

const clamp = (value: number, max: number): number => {
  'worklet';
  return Math.min(Math.max(value, 0), max);
};

/**
 * Where a ripple starts, and how big it gets to cover its control. The place counts from the middle
 * of the control, because React Native swaps left and right in Arabic.
 */
export function rippleShape(box: Box, touch: Point | null): Point & { scale: number } {
  'worklet';
  const { width, height } = box;
  const x = touch ? clamp(touch.x - box.pageX, width) : width / 2;
  const y = touch ? clamp(touch.y - box.pageY, height) : height / 2;
  const reach = Math.hypot(Math.max(x, width - x), Math.max(y, height - y));
  return { x: x - width / 2, y: y - height / 2, scale: reach / (RIPPLE_SIZE / 2) };
}
