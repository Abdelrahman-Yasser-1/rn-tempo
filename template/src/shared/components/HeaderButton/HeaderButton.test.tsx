import { screen } from '@testing-library/react-native';

import { renderWithProviders } from '@test-utils/renderWithProviders';

import { HeaderButton } from './HeaderButton';

describe('HeaderButton', () => {
  it('answers a press', async () => {
    const onPress = jest.fn();
    const { user } = await renderWithProviders(
      <HeaderButton icon="bell" accessibilityLabel="Notifications" onPress={onPress} />,
    );

    await user.press(screen.getByRole('button', { name: 'Notifications' }));

    expect(onPress).toHaveBeenCalledTimes(1);
  });

  it.each([
    [2, true],
    [0, false],
    [undefined, false],
  ])('with a count of %s, has a dot: %s', async (count, hasDot) => {
    await renderWithProviders(
      <HeaderButton
        icon="bell"
        accessibilityLabel="Notifications"
        count={count}
        onPress={jest.fn()}
        testID="bell"
      />,
    );

    // eslint-disable-next-line rn-tempo/discouraged-syntax -- the mark says nothing by itself
    expect(screen.queryAllByTestId('bell.dot')).toHaveLength(hasDot ? 1 : 0);
  });
});
