import { onlineManager } from '@tanstack/react-query';
import { act, fireEvent, screen, waitFor } from '@testing-library/react-native';
import { http, HttpResponse } from 'msw';

import { itemKeys } from '@features/items/api/keys';
import { ITEMS_PAGE_SIZE, SEARCH_DEBOUNCE_MS } from '@features/items/constants';
import { setFlagOverride } from '@services/flags/flagOverrides';
import { useNetworkStore } from '@services/network/network';
import { actAsync } from '@test-utils/act';
import { server } from '@test-utils/msw/server';
import { renderWithProviders } from '@test-utils/renderWithProviders';
import { lightTheme } from '@theme/themes';

import { ItemsListScreen } from './ItemsListScreen';

const mockNavigation = { navigate: jest.fn(), goBack: jest.fn(), reset: jest.fn() };
jest.mock('@react-navigation/native', () => ({
  ...jest.requireActual<Record<string, unknown>>('@react-navigation/native'),
  useNavigation: () => mockNavigation,
}));

beforeEach(() => {
  mockNavigation.navigate.mockClear();
  mockNavigation.goBack.mockClear();
  mockNavigation.reset.mockClear();
});

async function renderItemsList() {
  return renderWithProviders(<ItemsListScreen />);
}

/** Every request the list makes, as its path plus query string. */
const requested: string[] = [];

function recordRequests() {
  server.events.on('request:start', ({ request }) => {
    const url = new URL(request.url);
    requested.push(`${url.pathname}?${url.searchParams.toString()}`);
  });
}

/** Requests whose path is `/products` with the given `skip`. */
const pagesAt = (skip: number) =>
  requested.filter(
    (entry) => entry.startsWith('/products?') && entry.includes(`skip=${String(skip)}`),
  );

const searches = () => requested.filter((entry) => entry.startsWith('/products/search?'));

/** Lets query-core's batched notifications run inside act, so no update lands after the test. */
async function settle() {
  await act(async () => {
    await new Promise<void>((resolve) => {
      setTimeout(resolve, 0);
    });
  });
}

/** Fires the list's `onEndReached` through the first rendered row (RNTL bubbles to the list). */
async function reachEnd() {
  await fireEvent(screen.getByLabelText(/^Red lipstick,/), 'endReached');
}

beforeEach(() => {
  useNetworkStore.setState({ isConnected: true, isInternetReachable: true });
  requested.length = 0;
  recordRequests();
});

afterEach(() => {
  server.events.removeAllListeners();
  setFlagOverride('itemsCreateEnabled', undefined);
});

describe('ItemsListScreen', () => {
  test('shows the first page of items with their formatted prices', async () => {
    await renderItemsList();

    expect(await screen.findByText('Red lipstick')).toBeOnTheScreen();
    expect(screen.getByText('$6.00')).toBeOnTheScreen();
    expect(pagesAt(0)).toHaveLength(1);
    expect(requested).toContain(`/products?limit=${String(ITEMS_PAGE_SIZE)}&skip=0`);
  });

  test('AC-N-2: shows the total as a plural count', async () => {
    await renderItemsList();

    expect(await screen.findByText(/^\d+ items$/)).toBeOnTheScreen();
  });

  test('shows the loading placeholder until the first page arrives', async () => {
    // Hold the first page until the placeholder is asserted; the mock server answers too fast to
    // catch it otherwise. Resolving falls through to the default products handler.
    const { promise: gate, resolve: release } = Promise.withResolvers<undefined>();
    server.use(
      http.get('*/products', async () => {
        await gate;
      }),
    );
    await renderItemsList();

    /* eslint-disable rn-tempo/discouraged-syntax -- the shimmer is decorative and has no role */
    expect(
      screen.getByTestId('items-list.loading', { includeHiddenElements: true }),
    ).toBeOnTheScreen();
    /* eslint-enable rn-tempo/discouraged-syntax -- end of the block disabled above */
    expect(screen.queryByText('Red lipstick')).not.toBeOnTheScreen();

    release(undefined);
    expect(await screen.findByText('Red lipstick')).toBeOnTheScreen();
    // eslint-disable-next-line rn-tempo/discouraged-syntax -- the shimmer is decorative and has no role
    expect(screen.queryByTestId('items-list.loading')).not.toBeOnTheScreen();
  });

  test('pressing an item opens its details', async () => {
    const { user } = await renderItemsList();
    await screen.findByText('Red lipstick');

    await user.press(screen.getByLabelText(/^Red lipstick,/));

    expect(mockNavigation.navigate).toHaveBeenCalledWith('ItemDetails', { itemId: 1 });
  });

  test('AC-1: reaching the end of the list loads the next page of 20', async () => {
    await renderItemsList();
    await screen.findByText('Red lipstick');

    await reachEnd();

    expect(await screen.findByText('Red lipstick 2')).toBeOnTheScreen();
    await settle();
    expect(pagesAt(20)).toHaveLength(1);
    expect(requested).toContain(`/products?limit=${String(ITEMS_PAGE_SIZE)}&skip=20`);
  });

  test('AC-2: pull to refresh reloads from the first page', async () => {
    await renderItemsList();
    await screen.findByText('Red lipstick');
    expect(pagesAt(0)).toHaveLength(1);

    await fireEvent(screen.getByLabelText(/^Red lipstick,/), 'refresh');

    await waitFor(() => {
      expect(pagesAt(0)).toHaveLength(2);
    });
    await settle();
    expect(pagesAt(20)).toHaveLength(0);
  });

  test('AC-6: keeps a place for the categories until they arrive', async () => {
    const { promise: gate, resolve: release } = Promise.withResolvers<undefined>();
    server.use(
      http.get('*/products/category-list', async () => {
        await gate;
      }),
    );
    await renderItemsList();
    await screen.findByText('Red lipstick');
    // eslint-disable-next-line rn-tempo/discouraged-syntax -- the shimmer is decorative
    expect(screen.getByTestId('items-list.categories-loading')).toBeOnTheScreen();

    release(undefined);
    expect(await screen.findByRole('button', { name: 'Kitchen' })).toBeOnTheScreen();
    // eslint-disable-next-line rn-tempo/discouraged-syntax -- the shimmer is decorative
    expect(screen.queryByTestId('items-list.categories-loading')).not.toBeOnTheScreen();
  });

  test('AC-7: shows that a search is running, and not the old rows without a connection', async () => {
    const { promise: gate, resolve: release } = Promise.withResolvers<undefined>();
    server.use(
      http.get('*/products/search', async () => {
        await gate;
      }),
    );
    const { user } = await renderItemsList();
    await screen.findByText('Red lipstick');
    await user.type(screen.getByLabelText('Search items'), 'chair');
    expect(await screen.findByLabelText('Loading')).toBeOnTheScreen();
    release(undefined);
    await waitFor(() => {
      expect(screen.queryByLabelText('Loading')).not.toBeOnTheScreen();
    });
    expect(screen.queryByText('Red lipstick')).not.toBeOnTheScreen();

    onlineManager.setOnline(false);
    await user.type(screen.getByLabelText('Search items'), ' red');
    expect(await screen.findByText('No internet connection')).toBeOnTheScreen();
    expect(screen.queryByText(/^\d+ items?$/)).not.toBeOnTheScreen();
    onlineManager.setOnline(true);
    await settle();
  });

  test('AC-3: a search with no matches shows the empty state', async () => {
    const { user } = await renderItemsList();
    await screen.findByText('Red lipstick');

    await user.type(screen.getByLabelText('Search items'), 'zzz-no-match');

    expect(await screen.findByText('No items found', {}, { timeout: 2000 })).toBeOnTheScreen();
    expect(screen.getByText('Try a different search or category.')).toBeOnTheScreen();
  });

  test('AC-3: a failed request shows the error state, and Retry loads the list', async () => {
    let isFailing = true;
    server.use(
      http.get('*/products', () =>
        isFailing ? HttpResponse.json({ message: 'boom' }, { status: 500 }) : undefined,
      ),
    );
    const { user } = await renderItemsList();

    expect(await screen.findByText('Something went wrong')).toBeOnTheScreen();

    isFailing = false;
    await user.press(screen.getByRole('button', { name: 'Try again' }));

    expect(await screen.findByText('Red lipstick')).toBeOnTheScreen();
    await settle();
  });

  test('AC-4: the search runs once, 300 ms after typing stops', async () => {
    jest.useFakeTimers({ doNotFake: ['setImmediate', 'nextTick', 'queueMicrotask'] });
    try {
      await renderItemsList();
      const input = screen.getByLabelText('Search items');

      await fireEvent.changeText(input, 'P');
      await actAsync(() => {
        jest.advanceTimersByTime(100);
      });
      await fireEvent.changeText(input, 'Red lipstick');

      await actAsync(() => {
        jest.advanceTimersByTime(SEARCH_DEBOUNCE_MS - 1);
      });
      expect(searches()).toHaveLength(0);

      await actAsync(() => {
        jest.advanceTimersByTime(1);
      });
      // The request leaves on the next tick; slow CI runners need the wait.
      await waitFor(() => {
        expect(searches()).toEqual(['/products/search?q=Red+lipstick&limit=20&skip=0']);
      });
    } finally {
      jest.useRealTimers();
    }
  });

  test('AC-6: the create button is shown while itemsCreateEnabled is on', async () => {
    const { user } = await renderItemsList();

    await user.press(screen.getByRole('button', { name: 'Create item' }));

    expect(mockNavigation.navigate).toHaveBeenCalledWith('ItemCreate');
  });

  test('AC-6: the create button is hidden while itemsCreateEnabled is off', async () => {
    setFlagOverride('itemsCreateEnabled', false);

    await renderItemsList();
    await screen.findByText('Red lipstick');

    expect(screen.queryByRole('button', { name: 'Create item' })).not.toBeOnTheScreen();
  });

  test('AC-8: a category loads its items from the first page, and again shows all', async () => {
    const { user } = await renderItemsList();
    await user.press(await screen.findByRole('button', { name: 'Beauty' }));

    expect(await screen.findByText('25 items')).toBeOnTheScreen();
    expect(requested).toContain('/products?category=beauty&limit=20&skip=0');

    await user.press(screen.getByRole('button', { name: 'Beauty' }));
    expect(await screen.findByText('100 items')).toBeOnTheScreen();
  });

  test('AC-8: a way to sort loads the list again and closes the sheet', async () => {
    const { user } = await renderItemsList();
    await screen.findByText('Red lipstick');
    await user.press(screen.getByRole('button', { name: 'Sort: Standard order' }));

    await user.press(await screen.findByRole('radio', { name: 'Price, high to low' }));

    await waitFor(() => {
      expect(requested).toContain('/products?sortBy=price&order=desc&limit=20&skip=0');
    });
    expect(screen.getByRole('button', { name: 'Sort: Price, high to low' })).toBeOnTheScreen();
  });

  test('AC-8: the chosen category keeps its chip when its last item is gone', async () => {
    let categories = ['beauty', 'toys'];
    server.use(http.get('*/products/category-list', () => HttpResponse.json(categories)));
    const { user, queryClient } = await renderItemsList();
    await user.press(await screen.findByRole('button', { name: 'Toys' }));

    categories = ['beauty'];
    await act(() => queryClient.invalidateQueries({ queryKey: itemKeys.categories() }));

    expect(screen.getByRole('button', { name: 'Toys' })).toBeOnTheScreen();
  });

  it('AC-7: has one side margin for the search, the chips and the rows', async () => {
    await renderItemsList();
    await screen.findByLabelText(/^Red lipstick,/);
    await settle();
    const margin = lightTheme.spacing.gutter;
    /* eslint-disable rn-tempo/discouraged-syntax -- margins are of boxes without a role */
    expect(screen.getByTestId('items-list.search')).toHaveStyle({ paddingHorizontal: margin });
    expect(screen.getByTestId('items-list.categories-row')).toHaveStyle({ paddingStart: margin });
    expect(screen.getByTestId('items-list.item-0')).toHaveStyle({ paddingHorizontal: margin });
    /* eslint-enable rn-tempo/discouraged-syntax -- the rest has roles */
  });
});
