import { onlineManager } from '@tanstack/react-query';
import { act, screen, waitFor } from '@testing-library/react-native';
import { http, HttpResponse } from 'msw';

import { ENV } from '@config/env';
import { refuse } from '@test-utils/msw/notifications';
import { server } from '@test-utils/msw/server';
import { renderWithProviders } from '@test-utils/renderWithProviders';

import { NotificationSettingsScreen } from './NotificationSettingsScreen';

function serveSettings() {
  const url = `${ENV.API_BASE_URL}/notifications/settings`;
  const saved: unknown[] = [];
  let settings: unknown = { news: true };
  server.use(
    http.get(url, () => HttpResponse.json(settings as object)),
    http.put(url, async ({ request }) => {
      settings = await request.json();
      saved.push(settings);
      return HttpResponse.json(settings as object);
    }),
  );
  return saved;
}

const renderScreen = () =>
  renderWithProviders(<NotificationSettingsScreen />, { authenticated: true });

afterEach(async () => {
  await act(() => {
    onlineManager.setOnline(true);
  });
});

describe('NotificationSettingsScreen', () => {
  test('AC-9: says that there is no connection, and loads when it is back', async () => {
    onlineManager.setOnline(false);
    serveSettings();
    await renderScreen();
    expect(await screen.findByRole('header', { name: 'No internet connection' })).toBeOnTheScreen();

    await act(() => {
      onlineManager.setOnline(true);
    });
    expect(await screen.findByRole('switch', { name: 'News' })).toBeOnTheScreen();
  });

  test('AC-9: the switch for news is saved', async () => {
    const saved = serveSettings();
    const { user } = await renderScreen();
    const news = await screen.findByRole('switch', { name: 'News' });
    expect(news).toBeChecked();

    await user.press(news);

    await waitFor(() => {
      expect(saved).toEqual([{ news: false }]);
    });
    expect(screen.getByRole('switch', { name: 'News' })).not.toBeChecked();
  });

  test('AC-9: it says that messages about the account always arrive', async () => {
    serveSettings();
    await renderScreen();
    expect(
      await screen.findByText(/Messages about your account always arrive\./),
    ).toBeOnTheScreen();
  });

  test('AC-9: a failed load shows no switch, and Retry loads it', async () => {
    refuse('get', '/settings');
    const { user } = await renderScreen();
    expect(await screen.findByText('Something went wrong')).toBeOnTheScreen();
    expect(screen.queryByRole('switch')).not.toBeOnTheScreen();

    serveSettings();
    await user.press(screen.getByRole('button', { name: 'Try again' }));

    expect(await screen.findByRole('switch', { name: 'News' })).toBeOnTheScreen();
  });
});
