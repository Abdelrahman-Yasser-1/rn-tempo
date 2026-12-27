import { screen } from '@testing-library/react-native';
import { Platform, Text } from 'react-native';

import { renderWithProviders } from '@test-utils/renderWithProviders';

import { ListGroupRow } from './ListGroupRow';

afterEach(() => {
  jest.restoreAllMocks();
});

describe('ListGroupRow', () => {
  it.each([
    ['ios', 'with a line above it', 2],
    ['android', 'without a line, because its rows stand apart', 1],
  ] as const)('shows its content on %s %s', async (os, _line, parts) => {
    jest.replaceProperty(Platform, 'OS', os);
    await renderWithProviders(
      <ListGroupRow testID="row">
        <Text>Lock the app</Text>
      </ListGroupRow>,
    );
    expect(screen.getByText('Lock the app')).toBeOnTheScreen();
    // eslint-disable-next-line rn-tempo/discouraged-syntax -- the row itself has no role
    expect(screen.getByTestId('row').children).toHaveLength(parts);
  });
});
