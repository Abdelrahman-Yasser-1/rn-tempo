import { screen, waitFor } from '@testing-library/react-native';
import { http, HttpResponse } from 'msw';

import { useAuthStore } from '@features/auth';
import { tokenStore } from '@services/secure-storage/tokenStore';
import { toast } from '@services/toast/toast';
import { createUser } from '@test-utils/factories/user';
import { server } from '@test-utils/msw/server';
import { renderWithProviders } from '@test-utils/renderWithProviders';

import { DeleteAccountScreen } from './DeleteAccountScreen';

const mockNavigation = { goBack: jest.fn() };
jest.mock('@react-navigation/native', () => ({
  ...jest.requireActual<Record<string, unknown>>('@react-navigation/native'),
  useNavigation: () => mockNavigation,
}));

/** The toast is not under test here; the spy only records calls. */
function silenceToast(): void {
  // Intentionally empty.
}

let toastSpy: jest.SpyInstance;

beforeEach(async () => {
  jest.clearAllMocks();
  toastSpy = jest.spyOn(toast, 'show').mockImplementation(silenceToast);
  await tokenStore.setTokens({
    accessToken: 'mock-access-token',
    refreshToken: 'mock-refresh-token',
  });
  useAuthStore.setState({ status: 'signedIn', user: createUser(), pendingLink: null });
});

afterEach(() => {
  toastSpy.mockRestore();
});

async function askToDelete(typed: string) {
  const view = await renderWithProviders(<DeleteAccountScreen />);
  if (typed !== '') {
    await view.user.type(screen.getByLabelText('Password'), typed);
  }
  await view.user.press(screen.getByRole('button', { name: 'Delete account' }));
  return view;
}

describe('DeleteAccountScreen', () => {
  test('says what is deleted, with the Maestro test IDs', async () => {
    await renderWithProviders(<DeleteAccountScreen />);

    /* eslint-disable rn-tempo/discouraged-syntax -- Maestro flows address these IDs */
    expect(screen.getByTestId('delete-account-screen')).toBeOnTheScreen();
    expect(screen.getByTestId('delete-account.password-input')).toBeOnTheScreen();
    expect(screen.getByTestId('delete-account.submit-button')).toBeOnTheScreen();
    /* eslint-enable rn-tempo/discouraged-syntax -- end of the block disabled above */
    expect(
      screen.getByText("This deletes your account and everything saved in it. It can't be undone."),
    ).toBeOnTheScreen();
  });

  test('AC-3: nothing is sent before the person confirms', async () => {
    const requests = jest.fn(() => HttpResponse.json({ success: true }));
    server.use(http.post('*/auth/delete-account', requests));
    const { user } = await askToDelete('emilyspass');

    expect(await screen.findByText('Delete your account?')).toBeOnTheScreen();
    await user.press(screen.getByRole('button', { name: 'Cancel' }));

    expect(requests).not.toHaveBeenCalled();
    expect(useAuthStore.getState().status).toBe('signedIn');
  });

  test('without a password there is no question', async () => {
    await askToDelete('');

    expect(await screen.findByText('Enter your password.')).toBeOnTheScreen();
    expect(screen.queryByText('Delete your account?')).not.toBeOnTheScreen();
  });

  test('AC-4: a deleted account signs the person out, without a sign-out request', async () => {
    const sent = jest.fn();
    const logouts = jest.fn(() => HttpResponse.json({ success: true }));
    server.use(
      http.post('*/auth/delete-account', async ({ request }) => {
        sent(await request.json());
        return HttpResponse.json({ success: true });
      }),
      http.post('*/auth/logout', logouts),
    );
    const { user } = await askToDelete('emilyspass');
    await user.press(await screen.findByRole('button', { name: 'Delete' }));

    await waitFor(() => {
      expect(useAuthStore.getState().status).toBe('signedOut');
    });
    expect(sent).toHaveBeenCalledWith({ password: 'emilyspass' });
    expect(tokenStore.hasTokens()).toBe(false);
    expect(logouts).not.toHaveBeenCalled();
    expect(toastSpy).toHaveBeenCalledWith({ type: 'success', title: 'Your account was deleted.' });
  });

  test('AC-5: a wrong password is shown at its field and the person stays signed in', async () => {
    server.use(
      http.post('*/auth/delete-account', () =>
        HttpResponse.json({ errors: [{ path: 'password', message: 'wrong' }] }, { status: 422 }),
      ),
    );
    const { user } = await askToDelete('not-mine-1');
    await user.press(await screen.findByRole('button', { name: 'Delete' }));

    expect(await screen.findByText('Incorrect password.')).toBeOnTheScreen();
    expect(screen.queryByText('Delete your account?')).not.toBeOnTheScreen();
    expect(useAuthStore.getState().status).toBe('signedIn');
    expect(tokenStore.hasTokens()).toBe(true);
  });

  test('a server error shows the generic message and keeps the account', async () => {
    server.use(http.post('*/auth/delete-account', () => HttpResponse.json({}, { status: 500 })));
    const { user } = await askToDelete('emilyspass');
    await user.press(await screen.findByRole('button', { name: 'Delete' }));

    expect(
      await screen.findByText('Something went wrong on our side. Please try again later.'),
    ).toBeOnTheScreen();
    expect(useAuthStore.getState().status).toBe('signedIn');
    expect(toastSpy).not.toHaveBeenCalled();
  });
});
