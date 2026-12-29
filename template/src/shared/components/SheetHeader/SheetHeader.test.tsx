import { screen } from '@testing-library/react-native';

import { renderWithProviders } from '@test-utils/renderWithProviders';

import { SheetHeader } from './SheetHeader';

describe('SheetHeader', () => {
  it('names the sheet for a screen reader', async () => {
    await renderWithProviders(<SheetHeader title="Sort by" onClose={jest.fn()} />);

    expect(screen.getByRole('header', { name: 'Sort by' })).toBeOnTheScreen();
  });

  it('closes the sheet', async () => {
    const onClose = jest.fn();
    const { user } = await renderWithProviders(<SheetHeader title="Sort by" onClose={onClose} />);

    await user.press(screen.getByRole('button', { name: 'Close' }));
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it('can say what it closes', async () => {
    await renderWithProviders(
      <SheetHeader title="Country" closeLabel="Close the list" onClose={jest.fn()} />,
    );

    expect(screen.getByRole('button', { name: 'Close the list' })).toBeOnTheScreen();
  });
});
