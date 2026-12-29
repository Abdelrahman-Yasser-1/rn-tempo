import { screen, waitFor } from '@testing-library/react-native';
import { http, HttpResponse } from 'msw';

import { authKeys, useAuthStore } from '@features/auth';
import { toast } from '@services/toast/toast';
import { createUser } from '@test-utils/factories/user';
import { server } from '@test-utils/msw/server';
import { renderWithProviders } from '@test-utils/renderWithProviders';

import { EditProfileScreen } from './EditProfileScreen';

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

const ORIGINAL = createUser({
  firstName: 'Ada',
  lastName: 'Lovelace',
  email: 'ada@example.test',
});

async function renderEditProfile() {
  return renderWithProviders(<EditProfileScreen />);
}

/** Records every PUT /users/:id body the screen sends. */
function recordUpdates() {
  const bodies: unknown[] = [];
  server.use(
    http.put('*/users/:id', async ({ request }) => {
      bodies.push(await request.json());
      return HttpResponse.json({ ...ORIGINAL, ...(bodies.at(-1) as object), id: ORIGINAL.id });
    }),
  );
  return bodies;
}

describe('EditProfileScreen', () => {
  let toastSpy: jest.SpyInstance;

  beforeEach(() => {
    // The toast is not under test here; the spy only records calls.
    toastSpy = jest.spyOn(toast, 'show').mockImplementation(() => {
      // Intentionally empty.
    });
    useAuthStore.setState({ status: 'signedIn', user: ORIGINAL });
  });

  afterEach(() => {
    toastSpy.mockRestore();
  });

  test('AC-1: starts with the current name and email in the fields', async () => {
    await renderEditProfile();

    expect(screen.getByLabelText('First name')).toHaveDisplayValue('Ada');
    expect(screen.getByLabelText('Last name')).toHaveDisplayValue('Lovelace');
    expect(screen.getByLabelText('Email')).toHaveDisplayValue('ada@example.test');
  });

  test('AC-2: invalid input shows field errors and sends no request', async () => {
    const bodies = recordUpdates();
    const { user } = await renderEditProfile();

    await user.clear(screen.getByLabelText('First name'));
    await user.type(screen.getByLabelText('First name'), 'A');
    await user.clear(screen.getByLabelText('Email'));
    await user.type(screen.getByLabelText('Email'), 'not-an-email');
    await user.press(screen.getByRole('button', { name: 'Save' }));

    expect(await screen.findByText('Enter at least 2 characters.')).toBeOnTheScreen();
    expect(screen.getByText('Enter a valid email address.')).toBeOnTheScreen();
    expect(bodies).toEqual([]);
    expect(mockNavigation.goBack).not.toHaveBeenCalled();
  });

  test('AC-3: valid input updates the cache before the server answers, then goes back', async () => {
    // Replaced by the executor below, before any request can use it.
    let release: () => void = () => {
      // Placeholder until the promise executor runs.
    };
    const gate = new Promise<void>((resolve) => {
      release = resolve;
    });
    server.use(
      http.put('*/users/:id', async ({ request }) => {
        const body = (await request.json()) as object;
        await gate;
        return HttpResponse.json({ ...ORIGINAL, ...body, id: ORIGINAL.id });
      }),
    );
    const { user, queryClient } = await renderEditProfile();
    queryClient.setQueryData(authKeys.me(), ORIGINAL);

    await user.clear(screen.getByLabelText('First name'));
    await user.type(screen.getByLabelText('First name'), 'Augusta');
    await user.press(screen.getByRole('button', { name: 'Save' }));

    expect(mockNavigation.goBack).not.toHaveBeenCalled();
    expect(queryClient.getQueryData(authKeys.me())).toMatchObject({ firstName: 'Augusta' });
    expect(useAuthStore.getState().user).toMatchObject({ firstName: 'Augusta' });

    release();
    await waitFor(() => {
      expect(mockNavigation.goBack).toHaveBeenCalledTimes(1);
    });
    await waitFor(() => {
      expect(queryClient.getQueryData(authKeys.me())).toMatchObject({ firstName: 'Augusta' });
    });
    expect(toastSpy).not.toHaveBeenCalled();
  });

  test('AC-3: the saved body carries the edited values', async () => {
    const bodies = recordUpdates();
    const { user } = await renderEditProfile();

    await user.clear(screen.getByLabelText('Last name'));
    await user.type(screen.getByLabelText('Last name'), 'Byron');
    await user.press(screen.getByRole('button', { name: 'Save' }));

    await waitFor(() => {
      expect(bodies).toHaveLength(1);
    });
    expect(bodies[0]).toEqual({
      firstName: 'Ada',
      lastName: 'Byron',
      email: 'ada@example.test',
    });
    await waitFor(() => {
      expect(mockNavigation.goBack).toHaveBeenCalledTimes(1);
    });
  });

  test('AC-4: a failed save rolls the cache and user back and shows an error toast', async () => {
    server.use(
      http.put('*/users/:id', () => HttpResponse.json({ message: 'boom' }, { status: 500 })),
    );
    const { user, queryClient } = await renderEditProfile();
    queryClient.setQueryData(authKeys.me(), ORIGINAL);

    await user.clear(screen.getByLabelText('First name'));
    await user.type(screen.getByLabelText('First name'), 'Augusta');
    await user.press(screen.getByRole('button', { name: 'Save' }));

    await waitFor(() => {
      expect(toastSpy).toHaveBeenCalledWith(
        expect.objectContaining({
          type: 'error',
          title: 'Something went wrong on our side. Please try again later.',
        }),
      );
    });
    expect(queryClient.getQueryData(authKeys.me())).toEqual(ORIGINAL);
    expect(useAuthStore.getState().user).toEqual(ORIGINAL);
    expect(mockNavigation.goBack).not.toHaveBeenCalled();
    expect(screen.getByLabelText('First name')).toHaveDisplayValue('Augusta');
  });

  test('AC-2: opened by a link without a stored user, it loads the user and then fills the form', async () => {
    useAuthStore.setState({ status: 'signedIn', user: null });
    // The server answers only after the loader was seen, however slow the computer is.
    let answer: (() => void) | undefined;
    const loaderSeen = new Promise<void>((resolve) => {
      answer = resolve;
    });
    server.use(
      http.get('*/auth/me', async () => {
        await loaderSeen;
        return HttpResponse.json(ORIGINAL);
      }),
    );

    await renderEditProfile();

    expect(screen.getByRole('progressbar')).toBeOnTheScreen();
    expect(screen.queryByRole('button', { name: 'Save' })).not.toBeOnTheScreen();
    answer?.();
    expect(await screen.findByDisplayValue('Lovelace')).toBeOnTheScreen();
    expect(screen.getByRole('button', { name: 'Save' })).toBeOnTheScreen();
  });
});
