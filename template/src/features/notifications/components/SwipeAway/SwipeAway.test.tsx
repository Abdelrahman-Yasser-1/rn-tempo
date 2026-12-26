import { screen } from '@testing-library/react-native';
import { I18nManager } from 'react-native';
import { createGestureController } from 'react-native-gesture-handler/jest-utils';
import * as Reanimated from 'react-native-reanimated';

import { Text } from '@shared/components';
import { actAsync } from '@test-utils/act';
import { renderWithProviders } from '@test-utils/renderWithProviders';

import { SwipeAway } from './SwipeAway';

const WIDTH = 750;
const FAR = 400;
const NEAR = 60;

const onSwipedAway = jest.fn();

const element = (itemKey = '1') => (
  <SwipeAway itemKey={itemKey} onSwipedAway={onSwipedAway} testID="row">
    <Text>Row</Text>
  </SwipeAway>
);

/** The style of the part that moves. The mocked styles are read when the component renders. */
/* eslint-disable rn-tempo/discouraged-syntax -- the moving view has no role of its own */
const content = () => screen.getByTestId('row.content');
const behind = () => screen.getByTestId('row.behind', { includeHiddenElements: true });
/* eslint-enable rn-tempo/discouraged-syntax -- end of the block disabled above */

async function renderRow() {
  const view = await renderWithProviders(element());
  const drag = async (translationX: number, { velocityX = 0, isCanceled = false } = {}) => {
    const pan = createGestureController<{ translationX: number; velocityX: number }>('row.pan');
    await actAsync(() => {
      pan.begin();
      pan.activate();
      pan.update({ translationX, velocityX });
      if (isCanceled) {
        pan.cancel({ translationX, velocityX });
      } else {
        pan.end({ translationX, velocityX });
      }
    });
  };
  const hold = async (translationX: number) => {
    const pan = createGestureController<{ translationX: number }>('row.pan');
    await actAsync(() => {
      pan.begin();
      pan.activate();
      pan.update({ translationX });
    });
    await view.rerender(element());
  };
  return { ...view, drag, hold };
}

const at = (translateX: number) => ({ transform: [{ translateX }] });

beforeEach(() => {
  onSwipedAway.mockClear();
});

afterEach(() => {
  jest.restoreAllMocks();
});

describe('SwipeAway', () => {
  test('AC-6: the row follows the finger to the left, and shows what is behind it', async () => {
    const { hold } = await renderRow();
    expect(content()).toHaveStyle(at(0));
    expect(behind()).toHaveStyle({ opacity: 0 });

    await hold(-NEAR);

    expect(content()).toHaveStyle(at(-NEAR));
    expect(behind()).toHaveStyle({ opacity: 1 });
  });

  test('AC-6: it does not move the other way', async () => {
    const { hold, drag } = await renderRow();
    await hold(NEAR);
    expect(content()).toHaveStyle(at(0));
    await drag(FAR);
    expect(onSwipedAway).not.toHaveBeenCalled();
  });

  test('AC-6: in Arabic it goes to the right', async () => {
    jest.replaceProperty(I18nManager, 'isRTL', true);
    const { hold, drag } = await renderRow();
    await hold(-NEAR);
    expect(content()).toHaveStyle(at(0));
    await hold(NEAR);
    expect(content()).toHaveStyle(at(NEAR));
    await drag(FAR);
    expect(onSwipedAway).toHaveBeenCalledTimes(1);
  });

  test('AC-6: far enough, it slides out and is removed once', async () => {
    const { drag, rerender } = await renderRow();
    await drag(-FAR);
    await rerender(element());
    expect(content()).toHaveStyle(at(-WIDTH));
    expect(onSwipedAway).toHaveBeenCalledTimes(1);
  });

  test('AC-6: a short pull goes back, and a quick flick is enough', async () => {
    const { drag, rerender } = await renderRow();
    await drag(-NEAR);
    await rerender(element());
    expect(content()).toHaveStyle(at(0));
    expect(onSwipedAway).not.toHaveBeenCalled();

    await drag(-NEAR, { velocityX: -1500 });
    expect(onSwipedAway).toHaveBeenCalledTimes(1);
  });

  test('AC-6: a calm swipe over a third of the width is enough', async () => {
    const { drag } = await renderRow();
    await drag(-WIDTH / 3, { velocityX: -400 });
    expect(onSwipedAway).toHaveBeenCalledTimes(1);
  });

  test('AC-6: a flick back to its place keeps the row', async () => {
    const { drag } = await renderRow();
    await drag(-FAR, { velocityX: 1500 });
    expect(onSwipedAway).not.toHaveBeenCalled();
  });

  test('AC-6: when the system takes the touch away, the row goes back', async () => {
    const { drag, rerender } = await renderRow();
    await drag(-FAR, { isCanceled: true });
    await rerender(element());
    expect(content()).toHaveStyle(at(0));
    expect(onSwipedAway).not.toHaveBeenCalled();
  });

  test('AC-6: a view that the list uses again starts in its place', async () => {
    const { drag, rerender } = await renderRow();
    await drag(-FAR);
    await rerender(element('2'));
    await rerender(element('2'));
    expect(content()).toHaveStyle(at(0));
    expect(behind()).toHaveStyle({ opacity: 0 });
  });

  test('AC-6: with Reduce Motion it is removed without sliding out', async () => {
    jest.spyOn(Reanimated, 'useReducedMotion').mockReturnValue(true);
    const withTiming = jest.spyOn(Reanimated, 'withTiming');
    const { drag } = await renderRow();
    await drag(-FAR);
    expect(onSwipedAway).toHaveBeenCalledTimes(1);
    await drag(-NEAR);
    expect(withTiming).not.toHaveBeenCalled();
  });
});
