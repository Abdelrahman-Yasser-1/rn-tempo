import { screen } from '@testing-library/react-native';
import * as Reanimated from 'react-native-reanimated';

import { ANIMATIONS } from '@assets/animations';
import { paintAnimation } from '@shared/utils/paintAnimation';
import { renderWithProviders } from '@test-utils/renderWithProviders';
import { darkColors, lightColors } from '@theme/tokens';

import { LottieAnimation } from './LottieAnimation';

const { play } = jest.requireMock<{ play: jest.Mock }>('lottie-react-native');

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

const view = () => screen.getByTestId('art', { includeHiddenElements: true }); // eslint-disable-line rn-tempo/discouraged-syntax -- decoration has no role

describe('LottieAnimation', () => {
  afterEach(() => {
    play.mockClear();
    jest.restoreAllMocks();
  });

  it('AC-17: plays once and is hidden from screen readers', async () => {
    await renderWithProviders(<LottieAnimation name="empty" size={120} testID="art" />);
    expect(view()).toHaveProp('autoPlay', true);
    expect(view()).toHaveProp('loop', false);
    expect(view()).toHaveStyle({ width: 120, height: 120 });
    expect(screen.queryByTestId('art')).not.toBeOnTheScreen(); // eslint-disable-line rn-tempo/discouraged-syntax -- proves that it is hidden
  });

  it('AC-17: loops when asked', async () => {
    await renderWithProviders(<LottieAnimation name="loader" size={24} loop testID="art" />);
    expect(view()).toHaveProp('loop', true);
  });

  it('AC-8: waits on its first picture, then starts', async () => {
    const { rerender } = await renderWithProviders(
      <LottieAnimation name="splash" size={240} waiting testID="art" />,
    );
    expect(view()).toHaveProp('autoPlay', false);
    expect(play).not.toHaveBeenCalled();
    await rerender(<LottieAnimation name="splash" size={240} testID="art" />);
    expect(play).toHaveBeenCalledTimes(1);
  });

  it('AC-18: shows its last picture, and does not move, with reduced motion', async () => {
    jest.spyOn(Reanimated, 'useReducedMotion').mockReturnValue(true);
    await renderWithProviders(<LottieAnimation name="empty" size={120} loop testID="art" />);
    expect(view()).toHaveProp('autoPlay', false);
    expect(view()).toHaveProp('loop', false);
    expect(view()).toHaveProp('progress', 1);
  });

  it.each(Object.entries(ANIMATIONS))('AC-17: %s has only known colours', (_name, file) => {
    const names = paints(file).map(({ nm }) => nm);
    const isKnown = (nm: string) => Object.keys(lightColors).includes(nm);
    expect(names).not.toHaveLength(0);
    expect(names.filter((nm) => !isKnown(nm))).toEqual([]);
  });

  it('AC-17: looks different in the dark', () => {
    expect(paintAnimation(ANIMATIONS.search, lightColors)).not.toEqual(
      paintAnimation(ANIMATIONS.search, darkColors),
    );
  });
});
