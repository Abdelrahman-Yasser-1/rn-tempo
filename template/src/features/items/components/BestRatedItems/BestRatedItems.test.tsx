import { screen, waitFor } from '@testing-library/react-native';
import { http, HttpResponse } from 'msw';

import { createItem } from '@test-utils/factories/item';
import { server } from '@test-utils/msw/server';
import { renderWithProviders } from '@test-utils/renderWithProviders';

import { BestRatedItems } from './BestRatedItems';

const mockNavigate = jest.fn();
jest.mock('@react-navigation/native', () => ({
  ...jest.requireActual<Record<string, unknown>>('@react-navigation/native'),
  useNavigation: () => ({ navigate: mockNavigate }),
}));

const page = (products: unknown[]) =>
  HttpResponse.json({ products, total: products.length, skip: 0, limit: 4 });

beforeEach(() => {
  mockNavigate.mockClear();
});

describe('BestRatedItems', () => {
  test('asks for the four best and opens the one that is pressed', async () => {
    const asked = jest.fn();
    server.use(
      http.get('*/products', ({ request }) => {
        asked(new URL(request.url).search);
        return page([createItem({ id: 7, title: 'Office chair', price: 140 })]);
      }),
    );
    const { user } = await renderWithProviders(<BestRatedItems />);

    await user.press(await screen.findByRole('button', { name: 'Office chair, $140.00' }));

    expect(screen.getByRole('header', { name: 'Best rated' })).toBeOnTheScreen();
    expect(asked).toHaveBeenCalledWith('?sortBy=rating&order=desc&limit=4&skip=0');
    expect(mockNavigate).toHaveBeenCalledWith('ItemDetails', { itemId: 7 });
  });

  test.each([
    ['cannot load', () => HttpResponse.json({}, { status: 500 })],
    ['has nothing', () => page([])],
  ])('leaves no gap when it %s', async (_when, answer) => {
    server.use(http.get('*/products', answer));
    await renderWithProviders(<BestRatedItems />);

    await waitFor(() => {
      expect(screen.queryByText('Best rated')).not.toBeOnTheScreen();
    });
  });
});
