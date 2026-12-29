import { act, screen } from '@testing-library/react-native';
import type { ReactElement } from 'react';
import { Appearance } from 'react-native';
import * as Reanimated from 'react-native-reanimated';
import type * as Unistyles from 'react-native-unistyles';

import { renderWithProviders } from '@test-utils/renderWithProviders';
import { lightColors } from '@theme/tokens';

import { StartAnimation } from './StartAnimation';

const unistyles = jest.requireMock<typeof Unistyles>('react-native-unistyles');
const themeSpy = jest.fn();

const HIDDEN = { includeHiddenElements: true };
/* eslint-disable rn-tempo/discouraged-syntax -- a curtain without a role, hidden from screen readers */
const curtain = () => screen.queryByTestId('start-animation', HIDDEN);
const logo = () => screen.queryByTestId('start-animation.logo', HIDDEN);
/* eslint-enable rn-tempo/discouraged-syntax -- end of the block disabled above */

const wait = (ms: number) =>
  act(() => {
    jest.advanceTimersByTime(ms);
  });

describe('StartAnimation', () => {
  beforeEach(() => {
    // The mock of the library draws nothing.
    jest.spyOn(unistyles, 'ScopedTheme').mockImplementation(({ name, children }) => {
      themeSpy(name);
      return children as ReactElement;
    });
    jest.useFakeTimers();
  });

  afterEach(() => {
    jest.useRealTimers();
    jest.restoreAllMocks();
  });

  it('AC-19: looks like the native start screen while the app starts', async () => {
    await renderWithProviders(<StartAnimation status="loading" />);
    expect(curtain()).toHaveStyle({ backgroundColor: lightColors.background });
    expect(logo()).toHaveProp('autoPlay', false);
    await wait(60_000);
    expect(curtain()).not.toBeNull();
  });

  it.each([
    ['dark', 'dark'],
    ['light', 'light'],
    [null, 'light'],
  ] as const)('AC-8: has the mode of the phone (%s), as the native one', async (scheme, name) => {
    jest.spyOn(Appearance, 'getColorScheme').mockReturnValue(scheme);
    await renderWithProviders(<StartAnimation status="loading" />);
    expect(themeSpy).toHaveBeenLastCalledWith(name);
  });

  it('AC-19: never takes a touch from the app below, or the word of a screen reader', async () => {
    await renderWithProviders(<StartAnimation status="ready" />);
    expect(curtain()).toHaveProp('pointerEvents', 'none');
    expect(curtain()).toHaveProp('accessibilityElementsHidden', true);
    expect(curtain()).toHaveProp('importantForAccessibility', 'no-hide-descendants');
  });

  it('AC-19: takes one beat when the app is ready, and is gone within a second', async () => {
    const { rerender } = await renderWithProviders(<StartAnimation status="loading" />);
    await rerender(<StartAnimation status="ready" />);
    expect(logo()).toHaveProp('autoPlay', true);
    expect(logo()).toHaveProp('loop', false);
    await wait(500);
    expect(curtain()).not.toBeNull();
    await wait(499);
    expect(curtain()).toBeNull();
  });

  it('AC-19: does not come back when the app starts again', async () => {
    const { rerender } = await renderWithProviders(<StartAnimation status="blocked" />);
    await wait(999);
    await rerender(<StartAnimation status="loading" />);
    await rerender(<StartAnimation status="ready" />);
    expect(curtain()).toBeNull();
  });

  it('AC-19: leaves at once, without a beat, for a screen that stops the app', async () => {
    await renderWithProviders(<StartAnimation status="blocked" />);
    expect(logo()).toHaveProp('autoPlay', false);
    await wait(200);
    expect(curtain()).toBeNull();
  });

  it('AC-18: only fades with reduced motion', async () => {
    jest.spyOn(Reanimated, 'useReducedMotion').mockReturnValue(true);
    const fade = jest.spyOn(Reanimated, 'withTiming');
    const pause = jest.spyOn(Reanimated, 'withDelay');
    await renderWithProviders(<StartAnimation status="ready" />);
    expect(logo()).toHaveProp('autoPlay', false);
    // Reanimated skips an animation with reduced motion unless it is told not to.
    const { Never } = Reanimated.ReduceMotion;
    expect(fade).toHaveBeenCalledWith(1, { duration: 200, reduceMotion: Never });
    expect(pause).toHaveBeenCalledWith(0, expect.anything(), Never);
    await wait(200);
    expect(curtain()).toBeNull();
  });
});
