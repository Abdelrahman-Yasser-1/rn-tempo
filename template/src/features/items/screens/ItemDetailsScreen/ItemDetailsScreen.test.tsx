import { onlineManager } from '@tanstack/react-query';
import { act, screen, waitFor } from '@testing-library/react-native';
import { http, HttpResponse } from 'msw';
import type { ComponentProps } from 'react';

import { fetchItem } from '@features/items/api/items.api';
import { itemKeys } from '@features/items/api/keys';
import { useNetworkStore } from '@services/network/network';
import { tokenStore } from '@services/secure-storage/tokenStore';
import { toast } from '@services/toast/toast';
import { server } from '@test-utils/msw/server';
import { renderWithProviders } from '@test-utils/renderWithProviders';
import { MOCK_ACCESS_TOKEN, MOCK_REFRESH_TOKEN } from '@test-utils/seed';

import { ItemDetailsScreen } from './ItemDetailsScreen';

type ItemDetailsProps = ComponentProps<typeof ItemDetailsScreen>;

const mockNavigation = { navigate: jest.fn(), goBack: jest.fn(), reset: jest.fn() };
jest.mock('@react-navigation/native', () => ({
  ...jest.requireActual<Record<string, unknown>>('@react-navigation/native'),
  useNavigation: () => mockNavigation,
}));
// @tempo-feature:webview:start

const mockRootNavigate = jest.fn<undefined, [string, object]>();
jest.mock('@navigation/navigationRef', () => ({
  navigationRef: {
    isReady: () => true,
    navigate: (name: string, params: object) => {
      mockRootNavigate(name, params);
    },
  },
}));
// @tempo-feature:webview:end

beforeEach(() => {
  mockNavigation.navigate.mockClear();
  mockNavigation.goBack.mockClear();
  mockNavigation.reset.mockClear();
});

async function renderDetails(itemId: number) {
  const props = {
    route: { key: 'ItemDetails', name: 'ItemDetails', params: { itemId } },
  } as unknown as ItemDetailsProps;
  return renderWithProviders(<ItemDetailsScreen {...props} />);
}

beforeEach(async () => {
  await tokenStore.setTokens({ accessToken: MOCK_ACCESS_TOKEN, refreshToken: MOCK_REFRESH_TOKEN });
  useNetworkStore.setState({ isConnected: true, isInternetReachable: true });
});

afterEach(async () => {
  await act(() => {
    onlineManager.setOnline(true);
  });
});

describe('ItemDetailsScreen', () => {
  test('AC-7: says that there is no connection, and loads when it is back', async () => {
    onlineManager.setOnline(false);
    await renderDetails(1);
    expect(await screen.findByRole('header', { name: 'No internet connection' })).toBeOnTheScreen();

    await act(() => {
      onlineManager.setOnline(true);
    });
    expect(await screen.findByText('Red lipstick')).toBeOnTheScreen();
  });

  test('AC-7: shows a shimmer, then the title, image and formatted price', async () => {
    await renderDetails(1);

    // The shimmer has no text or role, so its testID is the only handle.
    // eslint-disable-next-line rn-tempo/discouraged-syntax -- decorative shimmer: testID is the only handle
    expect(screen.getByTestId('item-details.loading')).toBeOnTheScreen();

    expect(await screen.findByText('Red lipstick')).toBeOnTheScreen();
    expect(screen.getByLabelText('Red lipstick')).toBeOnTheScreen();
    expect(screen.getByText('$6.00')).toBeOnTheScreen();
    // eslint-disable-next-line rn-tempo/discouraged-syntax -- decorative shimmer: testID is the only handle
    expect(screen.queryByTestId('item-details.loading')).not.toBeOnTheScreen();
  });

  test('AC-7: shows the category, rating, stock and description of the item', async () => {
    await renderDetails(1);

    expect(await screen.findByText('Red lipstick')).toBeOnTheScreen();
    for (const text of ['Category', 'Beauty', 'Rating', '3.1 / 5', 'In stock', '11']) {
      expect(screen.getByText(text)).toBeOnTheScreen();
    }
    expect(screen.getByText('A creamy lipstick that keeps its colour all day.')).toBeOnTheScreen();
  });

  test('a missing item shows the error state, and Retry asks again', async () => {
    let isMissing = true;
    server.use(
      http.get('*/products/:id', ({ params }) =>
        isMissing
          ? HttpResponse.json({ message: 'not found' }, { status: 404 })
          : HttpResponse.json({
              id: Number(params.id),
              title: 'Found it',
              description: 'Now it exists',
              price: 9,
              category: 'beauty',
              thumbnail: 'https://example.test/thumb.webp',
              rating: 4,
              stock: 1,
            }),
      ),
    );
    const { user } = await renderDetails(999);

    expect(await screen.findByText('Something went wrong')).toBeOnTheScreen();

    isMissing = false;
    await user.press(screen.getByRole('button', { name: 'Try again' }));

    expect(await screen.findByText('Found it')).toBeOnTheScreen();
  });

  test('AC-9: the edit button opens the form of the item', async () => {
    const { user } = await renderDetails(1);

    await user.press(await screen.findByRole('button', { name: 'Edit item' }));

    expect(mockNavigation.navigate).toHaveBeenCalledWith('ItemEdit', { itemId: 1 });
  });

  test('AC-10: deleting asks first, then deletes, closes and reloads the list', async () => {
    const { user, queryClient } = await renderDetails(8);
    queryClient.setQueryData(itemKeys.list({ q: '' }), {});
    await user.press(await screen.findByRole('button', { name: 'Delete item' }));
    expect(screen.getByText('“Apples” will be gone for everybody.')).toBeOnTheScreen();

    await user.press(screen.getByRole('button', { name: 'Delete' }));

    await waitFor(() => {
      expect(mockNavigation.goBack).toHaveBeenCalledTimes(1);
    });
    await expect(fetchItem(8)).rejects.toMatchObject({ status: 404 });
    expect(queryClient.getQueryState(itemKeys.list({ q: '' }))?.isInvalidated).toBe(true);
  });

  test('AC-10: without the confirmation nothing is deleted', async () => {
    const { user } = await renderDetails(9);
    await user.press(await screen.findByRole('button', { name: 'Delete item' }));

    await user.press(screen.getByRole('button', { name: 'Cancel' }));

    expect(mockNavigation.goBack).not.toHaveBeenCalled();
    await expect(fetchItem(9)).resolves.toMatchObject({ id: 9 });
  });

  test('AC-11: an item that is already gone says so and the question closes', async () => {
    server.use(http.delete('*/products/:id', () => HttpResponse.json({}, { status: 404 })));
    const show = jest.spyOn(toast, 'show');
    const { user } = await renderDetails(1);
    await user.press(await screen.findByRole('button', { name: 'Delete item' }));

    await user.press(screen.getByRole('button', { name: 'Delete' }));

    await waitFor(() => {
      expect(show).toHaveBeenCalledWith(expect.objectContaining({ type: 'error' }));
    });
    expect(screen.queryByText('Delete this item?')).not.toBeOnTheScreen();
    expect(mockNavigation.goBack).not.toHaveBeenCalled();
  });
  // @tempo-feature:webview:start

  test('"Open product page" opens the web view with the product page and the item title', async () => {
    const { user } = await renderDetails(1);

    await user.press(await screen.findByRole('button', { name: 'Open product page' }));

    expect(mockRootNavigate).toHaveBeenCalledTimes(1);
    expect(mockRootNavigate).toHaveBeenCalledWith('WebView', {
      url: 'https://dummyjson.com/docs/products',
      title: 'Red lipstick',
    });
  });
  // @tempo-feature:webview:end
});
