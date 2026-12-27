import { screen } from '@testing-library/react-native';
import { Text } from 'react-native';

import { renderWithProviders } from '@test-utils/renderWithProviders';

import { ListGroup, useListGroup } from './ListGroup';

function Row() {
  return <Text>{useListGroup() ? 'in a group' : 'alone'}</Text>;
}

describe('ListGroup', () => {
  it('AC-5: shows its title as a header above the rows', async () => {
    await renderWithProviders(
      <ListGroup title="Security">
        <Row />
      </ListGroup>,
    );
    expect(screen.getByRole('header', { name: 'Security' })).toBeOnTheScreen();
  });

  it('has no header without a title', async () => {
    await renderWithProviders(
      <ListGroup>
        <Row />
      </ListGroup>,
    );
    expect(screen.queryByRole('header')).not.toBeOnTheScreen();
  });

  it('AC-5: tells its rows that they are in a group', async () => {
    await renderWithProviders(
      <>
        <Row />
        <ListGroup>
          <Row />
        </ListGroup>
      </>,
    );
    expect(screen.getByText('alone')).toBeOnTheScreen();
    expect(screen.getByText('in a group')).toBeOnTheScreen();
  });
});
