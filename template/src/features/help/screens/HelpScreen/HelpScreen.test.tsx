import { onlineManager } from '@tanstack/react-query';
import { act, fireEvent, screen, waitFor } from '@testing-library/react-native';
import { http, HttpResponse } from 'msw';
import { AccessibilityInfo } from 'react-native';

import { ENV } from '@config/env';
import { server } from '@test-utils/msw/server';
import { renderWithProviders } from '@test-utils/renderWithProviders';

import { HelpScreen } from './HelpScreen';

const mockNavigation = { navigate: jest.fn(), goBack: jest.fn(), isFocused: () => true };
jest.mock('@react-navigation/native', () => ({
  ...jest.requireActual<Record<string, unknown>>('@react-navigation/native'),
  useNavigation: () => mockNavigation,
}));

const LIST_URL = `${ENV.API_BASE_URL}/content/help-article`;
const LANGUAGE = 'How do I change the language?';
const PASSWORD = 'How do I change my password?';

const article = (slug: string, title: string, fallbackFields: readonly string[] = []) => ({
  id: slug,
  slug,
  type: 'help-article',
  locale: 'en',
  availableLocales: ['en'],
  fallbackFields,
  fields: { title, body: `Answer to ${title}` },
  updatedAt: '2026-01-01T00:00:00.000Z',
  publishedAt: '2026-01-01T00:00:00.000Z',
});

const answerWith = (items: readonly object[]) => {
  server.use(http.get(LIST_URL, () => HttpResponse.json({ items, nextCursor: null })));
};

const question = (name: string) => screen.findByRole('button', { name });
const searchFor = async (text: string) => {
  await fireEvent.changeText(screen.getByLabelText('Search the answers'), text);
};

beforeEach(() => {
  mockNavigation.navigate.mockClear();
});

afterEach(async () => {
  await act(() => {
    onlineManager.setOnline(true);
  });
});

describe('HelpScreen', () => {
  test('AC-1: shows the questions in groups and opens answers in their place', async () => {
    const { user } = await renderWithProviders(<HelpScreen />);

    await user.press(await question(LANGUAGE));
    await user.press(await question(PASSWORD));

    expect(screen.getAllByRole('header').map((header) => header.props.children as unknown)).toEqual(
      expect.arrayContaining(['Your account', 'Privacy and security', 'Using the app']),
    );
    expect(screen.queryByText('Other questions')).toBeNull();
    // Both stay open, also in different groups.
    expect(screen.getByRole('button', { name: LANGUAGE })).toBeExpanded();
    expect(screen.getByText(/choose one of the five languages/)).toBeOnTheScreen();
    expect(screen.getByText(/Your other devices are signed out/)).toBeOnTheScreen();

    await user.press(await question(LANGUAGE));
    expect(screen.getByRole('button', { name: LANGUAGE })).toBeCollapsed();
    expect(screen.getByRole('button', { name: PASSWORD })).toBeExpanded();
  });

  test('AC-1: loads every page before it shows the questions', async () => {
    server.use(
      http.get(LIST_URL, ({ request }) =>
        HttpResponse.json(
          new URL(request.url).searchParams.get('cursor') === 'next'
            ? { items: [article('app-two', 'Second?')], nextCursor: null }
            : { items: [article('app-one', 'First?')], nextCursor: 'next' },
        ),
      ),
    );
    await renderWithProviders(<HelpScreen />);

    expect(await question('First?')).toBeOnTheScreen();
    expect(screen.getByRole('button', { name: 'Second?' })).toBeOnTheScreen();
  });

  test('AC-2: keeps the questions that match and reads out how many', async () => {
    const announce = jest.spyOn(AccessibilityInfo, 'announceForAccessibility');
    await renderWithProviders(<HelpScreen />, { language: 'es' });
    await question('¿Cómo cambio mi contraseña?');

    await fireEvent.changeText(
      screen.getByLabelText('Buscar en las respuestas'),
      'contrasena olvidado',
    );

    expect(await screen.findByText('1 respuesta')).toBeOnTheScreen();
    expect(screen.queryByRole('button', { name: '¿Cómo cambio mi contraseña?' })).toBeNull();
    expect(await question('He olvidado mi contraseña. ¿Qué puedo hacer?')).toBeOnTheScreen();
    expect(announce.mock.calls).toEqual([['1 respuesta']]);
    announce.mockRestore();
  });

  test('AC-3: leads to the contact form when nothing is found', async () => {
    const { user } = await renderWithProviders(<HelpScreen />);
    await question(LANGUAGE);

    await searchFor('zebra');

    expect(await screen.findByText('No answer found')).toBeOnTheScreen();
    await user.press(screen.getByRole('button', { name: 'Contact support' }));
    expect(mockNavigation.navigate).toHaveBeenCalledWith('Contact');
  });

  test('AC-3: also leads to the contact form under the questions', async () => {
    const { user } = await renderWithProviders(<HelpScreen />);
    await question(LANGUAGE);

    await user.press(screen.getByRole('button', { name: 'Contact support' }));

    expect(mockNavigation.navigate).toHaveBeenCalledWith('Contact');
  });

  test('AC-4: shows placeholders first, and says when there are no answers', async () => {
    answerWith([]);
    await renderWithProviders(<HelpScreen />);

    // eslint-disable-next-line rn-tempo/discouraged-syntax -- placeholders are hidden from screen readers
    expect(screen.getByTestId('help.loading', { includeHiddenElements: true })).toBeOnTheScreen();
    expect(await screen.findByText('No answers yet')).toBeOnTheScreen();
    expect(screen.queryByLabelText('Search the answers')).toBeNull();
    expect(screen.getByRole('button', { name: 'Contact support' })).toBeOnTheScreen();
  });

  test('AC-4: an error can be tried again', async () => {
    server.use(http.get(LIST_URL, () => HttpResponse.json({}, { status: 500 })));
    const { user } = await renderWithProviders(<HelpScreen />);
    const retry = await screen.findByRole('button', { name: 'Try again' });

    server.resetHandlers();
    await user.press(retry);

    expect(await question(LANGUAGE)).toBeOnTheScreen();
  });

  test('AC-4: an error on a later page is an error, not a short list', async () => {
    let isBroken = true;
    server.use(
      http.get(LIST_URL, ({ request }) => {
        if (!new URL(request.url).searchParams.has('cursor')) {
          return HttpResponse.json({ items: [article('app-one', 'First?')], nextCursor: 'next' });
        }
        return isBroken
          ? HttpResponse.json({}, { status: 500 })
          : HttpResponse.json({ items: [], nextCursor: null });
      }),
    );
    const { user } = await renderWithProviders(<HelpScreen />);
    const retry = await screen.findByRole('button', { name: 'Try again' });
    expect(screen.queryByRole('button', { name: 'First?' })).toBeNull();

    isBroken = false;
    await user.press(retry);

    expect(await question('First?')).toBeOnTheScreen();
  });

  test('AC-4: says that there is no connection, and loads when it is back', async () => {
    onlineManager.setOnline(false);
    await renderWithProviders(<HelpScreen />);

    expect(await screen.findByText(/No internet connection/)).toBeOnTheScreen();

    await act(() => {
      onlineManager.setOnline(true);
    });
    expect(await question(LANGUAGE)).toBeOnTheScreen();
  });

  test('AC-4: keeps the loaded articles when loading them again fails', async () => {
    const { queryClient } = await renderWithProviders(<HelpScreen />);
    await question(LANGUAGE);

    server.use(http.get(LIST_URL, () => HttpResponse.json({}, { status: 500 })));
    await act(() => queryClient.refetchQueries());

    await waitFor(() => {
      expect(queryClient.getQueryCache().getAll()[0]?.state.status).toBe('error');
    });
    expect(screen.getByRole('button', { name: LANGUAGE })).toBeOnTheScreen();
  });

  test('AC-5: says when an answer is only there in English', async () => {
    answerWith([article('app-one', 'First?', ['title', 'body']), article('app-two', 'Second?')]);
    const { user } = await renderWithProviders(<HelpScreen />, { language: 'de' });

    await user.press(await question('Second?'));
    expect(screen.queryByText(/noch nicht übersetzt/)).toBeNull();
    await user.press(await question('First?'));
    expect(screen.getByText(/noch nicht übersetzt/)).toBeOnTheScreen();
  });

  test('AC-1: shows the questions in Arabic', async () => {
    await renderWithProviders(<HelpScreen />, { language: 'ar' });

    expect(await question('كيف أغيّر اللغة؟')).toBeOnTheScreen();
    expect(screen.getByRole('header', { name: 'استخدام التطبيق' })).toBeOnTheScreen();
  });
});
