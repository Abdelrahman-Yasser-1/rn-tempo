import { onlineManager } from '@tanstack/react-query';
import { act, fireEvent, screen, waitFor } from '@testing-library/react-native';
import { http, HttpResponse } from 'msw';
import type { ComponentProps } from 'react';

import { useAuthStore } from '@features/auth';
import { itemKeys } from '@features/items/api/keys';
import { tokenStore } from '@services/secure-storage/tokenStore';
import { toast } from '@services/toast/toast';
import { server } from '@test-utils/msw/server';
import { renderWithProviders } from '@test-utils/renderWithProviders';
import { MOCK_ACCESS_TOKEN, MOCK_REFRESH_TOKEN } from '@test-utils/seed';

import { ItemEditScreen } from './ItemEditScreen';

const mockGoBack = jest.fn();
jest.mock('@react-navigation/native', () => ({
  ...jest.requireActual<Record<string, unknown>>('@react-navigation/native'),
  useNavigation: () => ({ goBack: mockGoBack }),
}));

const sent: { method: string; body: unknown }[] = [];

beforeEach(async () => {
  mockGoBack.mockClear();
  sent.length = 0;
  await tokenStore.setTokens({ accessToken: MOCK_ACCESS_TOKEN, refreshToken: MOCK_REFRESH_TOKEN });
  server.events.on('request:start', ({ request }) => {
    if (request.method !== 'GET') {
      void request
        .clone()
        .json()
        .then((body: unknown) => sent.push({ method: request.method, body }));
    }
  });
});

afterEach(() => {
  server.events.removeAllListeners();
});

async function renderEdit(itemId: number) {
  const props = {
    route: { key: 'ItemEdit', name: 'ItemEdit', params: { itemId } },
  } as unknown as ComponentProps<typeof ItemEditScreen>;
  return renderWithProviders(<ItemEditScreen {...props} />);
}

const save = () => fireEvent.press(screen.getByRole('button', { name: 'Save changes' }));

afterEach(async () => {
  await act(() => {
    onlineManager.setOnline(true);
  });
});

describe('ItemEditScreen', () => {
  test('AC-9: says that there is no connection, and loads when it is back', async () => {
    onlineManager.setOnline(false);
    await renderEdit(4);
    expect(await screen.findByRole('header', { name: 'No internet connection' })).toBeOnTheScreen();

    await act(() => {
      onlineManager.setOnline(true);
    });
    expect(await screen.findByDisplayValue('Strawberries')).toBeOnTheScreen();
  });

  test('AC-9: only what changed is sent, and the details show the answer', async () => {
    const { queryClient } = await renderEdit(4);
    expect(await screen.findByDisplayValue('Strawberries')).toBeOnTheScreen();

    await fireEvent.changeText(screen.getByDisplayValue('Strawberries'), ' Better product ');
    await fireEvent.press(screen.getByRole('button', { name: 'Increase' }));
    await save();

    await waitFor(() => {
      expect(mockGoBack).toHaveBeenCalledTimes(1);
    });
    expect(sent).toEqual([
      { method: 'PUT', body: { title: 'Better product', stock: expect.any(Number) as number } },
    ]);
    expect(queryClient.getQueryData(itemKeys.detail(4))).toMatchObject({
      title: 'Better product',
      description: 'Sweet strawberries, 500 g.',
    });
  });

  test('AC-9: a late edit cannot put a signed-out item back in the cache', async () => {
    const { queryClient } = await renderEdit(5);
    const title = await screen.findByDisplayValue('Pressed powder');
    const item = queryClient.getQueryData<object>(itemKeys.detail(5));
    server.use(
      http.put('*/products/5', async () => {
        await useAuthStore.getState().signOut();
        queryClient.clear();
        return HttpResponse.json({ ...item, title: 'Late' });
      }),
    );
    await fireEvent.changeText(title, 'Late');
    await save();
    await waitFor(() => {
      expect(mockGoBack).toHaveBeenCalled();
    });
    expect(queryClient.getQueryData(itemKeys.detail(5))).toBeUndefined();
  });

  test('AC-9: an unchanged form sends nothing and closes', async () => {
    await renderEdit(5);
    expect(await screen.findByDisplayValue('Pressed powder')).toBeOnTheScreen();

    await save();

    await waitFor(() => {
      expect(mockGoBack).toHaveBeenCalledTimes(1);
    });
    expect(sent).toEqual([]);
  });

  test('AC-9: a wrong price says so and sends nothing', async () => {
    await renderEdit(5);
    await fireEvent.changeText(await screen.findByLabelText('Price (USD)'), '0');

    await save();

    expect(await screen.findByText('Enter a price greater than 0.')).toBeOnTheScreen();
    expect(sent).toEqual([]);
    expect(mockGoBack).not.toHaveBeenCalled();
  });

  test('AC-11: an item that is gone says so, reloads the list and keeps the form', async () => {
    const show = jest.spyOn(toast, 'show');
    server.use(http.put('*/products/:id', () => HttpResponse.json({}, { status: 404 })));
    const { queryClient } = await renderEdit(6);
    queryClient.setQueryData(itemKeys.list({ q: '' }), {});
    await fireEvent.changeText(await screen.findByDisplayValue('Chopping board'), 'Other');

    await save();

    await waitFor(() => {
      expect(queryClient.getQueryState(itemKeys.list({ q: '' }))?.isInvalidated).toBe(true);
    });
    expect(show).toHaveBeenCalledWith(expect.objectContaining({ type: 'error' }));
    expect(mockGoBack).not.toHaveBeenCalled();
    expect(screen.getByDisplayValue('Other')).toBeOnTheScreen();
  });

  test('a failed load can be tried again', async () => {
    let isFailing = true;
    server.use(
      http.get('*/products/:id', () =>
        isFailing ? HttpResponse.json({ message: 'boom' }, { status: 500 }) : undefined,
      ),
    );
    await renderEdit(7);
    const retry = await screen.findByRole('button', { name: 'Try again' });

    isFailing = false;
    await fireEvent.press(retry);

    expect(await screen.findByDisplayValue('Wide sofa')).toBeOnTheScreen();
  });
});
