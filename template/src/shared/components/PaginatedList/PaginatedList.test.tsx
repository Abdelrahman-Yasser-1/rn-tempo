import { onlineManager, type InfiniteData } from '@tanstack/react-query';
import { act, fireEvent, screen } from '@testing-library/react-native';
import { Text } from 'react-native';
import { SafeAreaInsetsContext } from 'react-native-safe-area-context';

import { toast } from '@services/toast/toast';
import { renderWithProviders } from '@test-utils/renderWithProviders';

import { PaginatedList } from './PaginatedList';
import type { PaginatedQuery } from './types';

const showError = jest.spyOn(toast, 'error').mockImplementation();

afterEach(() => {
  showError.mockClear();
  onlineManager.setOnline(true);
});

type Page = Readonly<{ rows: readonly string[] }>;

function makeQuery(overrides: Partial<PaginatedQuery<Page>> = {}): PaginatedQuery<Page> {
  const data: InfiniteData<Page> = {
    pages: [{ rows: ['Alpha', 'Beta'] }, { rows: ['Gamma'] }],
    pageParams: [0, 1],
  };
  return {
    data,
    error: null,
    fetchStatus: 'idle',
    isPending: false,
    isRefetching: false,
    isPlaceholderData: false,
    isFetchingNextPage: false,
    isFetchNextPageError: false,
    hasNextPage: true,
    fetchNextPage: jest.fn(),
    refetch: jest.fn().mockResolvedValue({ isError: false }),
    ...overrides,
  };
}

/** Lets FlashList's deferred load callback run inside act, so no update lands after the test. */
async function settle() {
  await act(async () => {
    await new Promise<void>((resolve) => {
      setTimeout(resolve, 0);
    });
  });
}

async function renderList(query: PaginatedQuery<Page>) {
  const view = await renderWithProviders(
    <PaginatedList
      query={query}
      getItems={(page) => page.rows}
      renderItem={({ item }) => <Text>{item}</Text>}
      keyExtractor={(item) => item}
      testID="list"
    />,
  );
  await settle();
  return view;
}

describe('PaginatedList', () => {
  it('says that there is no connection when the first page waits for one', async () => {
    const query = makeQuery({ data: undefined, isPending: true, fetchStatus: 'paused' });
    const { user } = await renderList(query);

    expect(screen.getByRole('header', { name: 'No internet connection' })).toBeOnTheScreen();
    await user.press(screen.getByRole('button', { name: 'Try again' }));
    expect(query.refetch).toHaveBeenCalledTimes(1);
  });

  it('AC-H-6: shows a row that arrives above the first one to a person at the top', async () => {
    await renderList(makeQuery());
    // eslint-disable-next-line rn-tempo/discouraged-syntax -- a scroll view has no role to find
    expect(screen.getByTestId('list.list').props).toMatchObject({
      maintainVisibleContentPosition: { autoscrollToTopThreshold: 20 },
    });
  });

  it('AC-G-5: ends clear of what covers the bottom of the screen', async () => {
    await renderWithProviders(
      <SafeAreaInsetsContext value={{ top: 0, bottom: 83, left: 0, right: 0 }}>
        <PaginatedList
          query={makeQuery()}
          getItems={(page) => page.rows}
          renderItem={({ item }) => <Text>{item}</Text>}
          keyExtractor={(item) => item}
          testID="list"
        />
      </SafeAreaInsetsContext>,
    );
    await settle();
    // eslint-disable-next-line rn-tempo/discouraged-syntax -- the scroll container has no role
    expect(screen.getByTestId('list.list')).toHaveProp('contentContainerStyle', {
      paddingBottom: 83,
    });
  });

  it('renders the items of every page', async () => {
    await renderList(makeQuery());
    expect(screen.getByText('Alpha')).toBeOnTheScreen();
    expect(screen.getByText('Gamma')).toBeOnTheScreen();
  });

  it('shows the default empty state without items', async () => {
    await renderList(makeQuery({ data: { pages: [{ rows: [] }], pageParams: [0] } }));
    expect(screen.getByText('Nothing to show')).toBeOnTheScreen();
  });

  it('shows the error state and retries through refetch', async () => {
    const refetch = jest.fn().mockResolvedValue({ isError: true });
    const { user } = await renderList(
      makeQuery({ data: undefined, error: new Error('boom'), refetch }),
    );
    await user.press(screen.getByRole('button', { name: 'Try again' }));
    expect(refetch).toHaveBeenCalledTimes(1);
  });

  it('shows the loading placeholder while the first page is pending', async () => {
    await renderList(makeQuery({ isPending: true, data: undefined }));
    expect(screen.queryByText('Alpha')).not.toBeOnTheScreen();
  });

  it('shows the shimmer, and neither items nor an error, while the first page loads', async () => {
    await renderList(makeQuery({ isPending: true, data: undefined }));
    /* eslint-disable rn-tempo/discouraged-syntax -- the shimmer is decorative and has no role */
    expect(screen.getByTestId('list.loading', { includeHiddenElements: true })).toBeOnTheScreen();
    expect(screen.queryByTestId('list.list')).not.toBeOnTheScreen();
    /* eslint-enable rn-tempo/discouraged-syntax -- end of the block disabled above */
    expect(screen.queryByRole('button', { name: 'Try again' })).not.toBeOnTheScreen();
  });

  it('shows the loadingComponent instead of the shimmer when given', async () => {
    await renderWithProviders(
      <PaginatedList
        query={makeQuery({ isPending: true, data: undefined })}
        getItems={(page: Page) => page.rows}
        renderItem={({ item }) => <Text>{item}</Text>}
        keyExtractor={(item) => item}
        loadingComponent={<Text>Custom loading</Text>}
        testID="list"
      />,
    );
    expect(screen.getByText('Custom loading')).toBeOnTheScreen();
  });

  it('AC-1: keeps the rows when loading them again fails', async () => {
    await renderList(makeQuery({ error: new Error('boom') }));
    expect(screen.getByText('Alpha')).toBeOnTheScreen();
    expect(screen.queryByText('Something went wrong')).not.toBeOnTheScreen();
  });

  it('AC-1: says so when a pull to refresh fails', async () => {
    const refetch = jest.fn().mockResolvedValue({ isError: true, error: new Error('boom') });
    await renderList(makeQuery({ refetch }));
    await fireEvent(screen.getByText('Alpha'), 'refresh');
    await settle();
    expect(showError).toHaveBeenCalledWith('Could not refresh', expect.anything());
  });

  it('AC-1: says that there is no connection when somebody pulls to refresh offline', async () => {
    onlineManager.setOnline(false);
    const refetch = jest.fn();
    await renderList(makeQuery({ refetch }));
    await fireEvent(screen.getByText('Alpha'), 'refresh');
    expect(showError).toHaveBeenCalledWith('No internet connection', expect.anything());
    expect(refetch).not.toHaveBeenCalled();
  });

  it('AC-2: offers to try again under the rows when the next page fails', async () => {
    const fetchNextPage = jest.fn();
    const { user } = await renderList(
      makeQuery({ error: new Error('boom'), isFetchNextPageError: true, fetchNextPage }),
    );
    expect(screen.getByText('Alpha')).toBeOnTheScreen();
    await user.press(screen.getByRole('button', { name: 'Try again' }));
    expect(fetchNextPage).toHaveBeenCalledTimes(1);
  });

  it.each([
    { isFetchNextPageError: true, error: new Error('boom') },
    { fetchStatus: 'paused' as const },
  ])('AC-2: does not ask again by itself for a page that did not come (%j)', async (state) => {
    const fetchNextPage = jest.fn();
    await renderList(makeQuery({ ...state, fetchNextPage }));
    await fireEvent(screen.getByText('Alpha'), 'endReached');
    expect(fetchNextPage).not.toHaveBeenCalled();
  });

  it('AC-2: says that the next page waits for a connection', async () => {
    await renderList(makeQuery({ fetchStatus: 'paused' }));
    expect(screen.getByText('No internet connection')).toBeOnTheScreen();
    expect(screen.getByText('Alpha')).toBeOnTheScreen();
  });

  it('shows a custom empty component instead of the default', async () => {
    await renderWithProviders(
      <PaginatedList
        query={makeQuery({ data: { pages: [{ rows: [] }], pageParams: [0] } })}
        getItems={(page: Page) => page.rows}
        renderItem={({ item }) => <Text>{item}</Text>}
        keyExtractor={(item) => item}
        ListEmptyComponent={<Text>No orders yet</Text>}
      />,
    );
    await settle();
    expect(screen.getByText('No orders yet')).toBeOnTheScreen();
    expect(screen.queryByText('Nothing to show')).not.toBeOnTheScreen();
  });

  it('loads the next page when the end is reached and there is one', async () => {
    const fetchNextPage = jest.fn();
    await renderList(makeQuery({ fetchNextPage, hasNextPage: true }));
    await fireEvent(screen.getByText('Alpha'), 'endReached');
    expect(fetchNextPage).toHaveBeenCalledTimes(1);
  });

  it('does not load more at the end of the last page', async () => {
    const fetchNextPage = jest.fn();
    await renderList(makeQuery({ fetchNextPage, hasNextPage: false }));
    await fireEvent(screen.getByText('Alpha'), 'endReached');
    expect(fetchNextPage).not.toHaveBeenCalled();
  });

  it('does not load more while a next page is already loading', async () => {
    const fetchNextPage = jest.fn();
    await renderList(makeQuery({ fetchNextPage, hasNextPage: true, isFetchingNextPage: true }));
    await fireEvent(screen.getByText('Alpha'), 'endReached');
    expect(fetchNextPage).not.toHaveBeenCalled();
  });

  it('lets the first tap reach a row while the keyboard is open', async () => {
    await renderList(makeQuery());
    // eslint-disable-next-line rn-tempo/discouraged-syntax -- the scroll view itself has no role
    expect(screen.getByTestId('list.list')).toHaveProp('keyboardShouldPersistTaps', 'handled');
  });

  it('refetches on pull to refresh', async () => {
    const refetch = jest.fn().mockResolvedValue({ isError: false });
    await renderList(makeQuery({ refetch }));
    await fireEvent(screen.getByText('Alpha'), 'refresh');
    await settle();
    expect(refetch).toHaveBeenCalledTimes(1);
    expect(showError).not.toHaveBeenCalled();
  });

  it('shows the footer loader only while the next page is loading', async () => {
    const { rerender } = await renderList(makeQuery());
    // eslint-disable-next-line rn-tempo/discouraged-syntax -- the loader is decorative and has no role
    expect(screen.queryByTestId('list.loading-more')).not.toBeOnTheScreen();

    await rerender(
      <PaginatedList
        query={makeQuery({ isFetchingNextPage: true })}
        getItems={(page: Page) => page.rows}
        renderItem={({ item }) => <Text>{item}</Text>}
        keyExtractor={(item) => item}
        testID="list"
      />,
    );
    await settle();
    // eslint-disable-next-line rn-tempo/discouraged-syntax -- the loader is decorative and has no role
    expect(screen.getByTestId('list.loading-more')).toBeOnTheScreen();
  });
});
