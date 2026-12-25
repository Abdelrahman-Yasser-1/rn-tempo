import { act, renderHook } from '@testing-library/react-native';

import { DEFAULT_LENGTH, useOtpInput } from './useOtpInput';

const LENGTH = 4;

type Params = Parameters<typeof useOtpInput>[0];

async function setup(overrides: Partial<Params> = {}) {
  const onChangeText = jest.fn();
  const onComplete = jest.fn();
  const view = await renderHook(() =>
    useOtpInput({ value: '', onChangeText, onComplete, length: LENGTH, ...overrides }),
  );
  const currentBox = () => view.result.current.boxes.findIndex((box) => box.isCurrent);
  const focus = async () => {
    await act(async () => {
      view.result.current.onFocus();
      await Promise.resolve();
    });
  };
  return { ...view, onChangeText, onComplete, currentBox, focus };
}

describe('useOtpInput', () => {
  test('has a box for each digit, and none is the current one before the field has focus', async () => {
    const { result, currentBox } = await setup({ value: '12' });

    expect(result.current.boxes.map((box) => box.digit)).toEqual(['1', '2', '', '']);
    expect(currentBox()).toBe(-1);
    expect(DEFAULT_LENGTH).toBe(6);
  });

  test('the box for the next digit is the current one', async () => {
    const { currentBox, focus } = await setup({ value: '12' });
    await focus();
    expect(currentBox()).toBe(2);
  });

  test('the last box stays the current one when the code is complete', async () => {
    const { currentBox, focus } = await setup({ value: '1234' });
    await focus();
    expect(currentBox()).toBe(3);
  });

  test('no box is the current one after the field lost focus', async () => {
    const { result, currentBox, focus } = await setup();
    await focus();
    await act(async () => {
      result.current.onBlur();
      await Promise.resolve();
    });
    expect(currentBox()).toBe(-1);
  });

  test('only digits count, at most as many as the code has', async () => {
    const { result, onChangeText, onComplete } = await setup();

    result.current.onChange('12-34 56');

    expect(onChangeText).toHaveBeenCalledWith('1234');
    expect(onComplete).toHaveBeenCalledWith('1234');
  });

  test('a letter changes nothing', async () => {
    const { result, onChangeText } = await setup({ value: '12' });

    result.current.onChange('12a');

    expect(onChangeText).not.toHaveBeenCalled();
  });

  test('a code without an onComplete handler still updates the text', async () => {
    const { result, onChangeText } = await setup({ onComplete: undefined, value: '123' });

    result.current.onChange('1234');

    expect(onChangeText).toHaveBeenCalledWith('1234');
  });
});
