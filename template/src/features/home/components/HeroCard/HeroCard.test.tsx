import { screen } from '@testing-library/react-native';

import { renderWithProviders } from '@test-utils/renderWithProviders';

import { HeroCard } from './HeroCard';

test('invites with a heading and one button', async () => {
  const onPress = jest.fn();
  const { user } = await renderWithProviders(
    <HeroCard title="Explore the catalog." action="Browse" onPress={onPress} />,
  );

  await user.press(screen.getByRole('button', { name: 'Browse' }));

  expect(screen.getByRole('header', { name: 'Explore the catalog.' })).toBeOnTheScreen();
  expect(onPress).toHaveBeenCalledTimes(1);
});
