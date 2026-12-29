import { screen } from '@testing-library/react-native';

import { Text } from '@shared/components/Text';
import { renderWithProviders } from '@test-utils/renderWithProviders';

import { StateTile } from './StateTile';

test('holds the picture of a state', async () => {
  await renderWithProviders(
    <StateTile>
      <Text>Picture</Text>
    </StateTile>,
  );

  expect(screen.getByText('Picture')).toBeOnTheScreen();
});
