import { palette } from './palette';
import { contrast } from './testContrast';
import { TILE_COLORS, type TileTone } from './tileColors';

describe('TILE_COLORS', () => {
  it.each(Object.keys(TILE_COLORS) as TileTone[])('AC-2: a white icon is clear on %s', (tone) => {
    expect(contrast(palette.white, TILE_COLORS[tone])).toBeGreaterThanOrEqual(3);
  });
});
