import { screen } from '@testing-library/react-native';
import { Text } from 'react-native';

import { renderWithProviders } from '@test-utils/renderWithProviders';

import { ListGroupRow } from './ListGroupRow';

describe('ListGroupRow', () => {
  it('AC-3: shows its content and nothing else, no line', async () => {
    await renderWithProviders(
      <ListGroupRow testID="row">
        <Text>Lock the app</Text>
      </ListGroupRow>,
    );
    expect(screen.getByText('Lock the app')).toBeOnTheScreen();
    // eslint-disable-next-line rn-tempo/discouraged-syntax -- the row itself has no role
    expect(screen.getByTestId('row').children).toHaveLength(1);
  });
});
