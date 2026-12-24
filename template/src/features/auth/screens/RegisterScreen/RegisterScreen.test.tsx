import { screen, waitFor } from '@testing-library/react-native';
import { http, HttpResponse } from 'msw';
import { Linking } from 'react-native';

import { ENV } from '@config/env';
import { server } from '@test-utils/msw/server';
import { renderWithProviders } from '@test-utils/renderWithProviders';

import { RegisterScreen } from './RegisterScreen';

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

const VALID_FORM = {
  firstName: 'Emily',
  lastName: 'Johnson',
  username: 'emily-new',
  email: 'emily@example.test',
  password: 'secret123',
};

async function renderRegister() {
  const view = await renderWithProviders(<RegisterScreen />);
  return view;
}

async function fillForm(
  user: Awaited<ReturnType<typeof renderRegister>>['user'],
  overrides: Partial<typeof VALID_FORM & { confirmPassword: string }> = {},
) {
  const values = { ...VALID_FORM, confirmPassword: VALID_FORM.password, ...overrides };
  await user.type(screen.getByLabelText('First name'), values.firstName);
  await user.type(screen.getByLabelText('Last name'), values.lastName);
  await user.type(screen.getByLabelText('Username'), values.username);
  await user.type(screen.getByLabelText('Email'), values.email);
  await user.type(screen.getByLabelText('Password'), values.password);
  await user.type(screen.getByLabelText('Confirm password'), values.confirmPassword);
}
describe('RegisterScreen', () => {
  test('lays out the header, title and subtitle with the Maestro test IDs', async () => {
    await renderRegister();

    /* eslint-disable rn-tempo/discouraged-syntax -- Maestro flows address these IDs */
    expect(screen.getByTestId('register-screen')).toBeOnTheScreen();
    expect(screen.getByTestId('register.header')).toBeOnTheScreen();
    expect(screen.getByTestId('register.submit-button')).toBeOnTheScreen();
    /* eslint-enable rn-tempo/discouraged-syntax -- end of the block disabled above */
    // The app bar and the page title are both headings named "Create account".
    expect(screen.getAllByRole('header', { name: 'Create account' })).toHaveLength(2);
    expect(screen.getByText('Enter your details to get started.')).toBeOnTheScreen();
  });

  test('AC-7: a valid form goes to Otp with purpose register', async () => {
    const { user } = await renderRegister();

    await fillForm(user);
    await user.press(screen.getByRole('button', { name: 'Continue' }));

    await waitFor(() => {
      expect(mockNavigation.navigate).toHaveBeenCalledWith('Otp', {
        target: VALID_FORM.email,
        purpose: 'register',
      });
    });
  });

  // Written out, because the local backend answers a taken name with 500 inside Jest, and with 409 outside of it.
  test.each([
    {
      field: 'username',
      backend: 'the local backend',
      status: 409,
      path: 'body.username',
      message: 'This username is taken.',
    },
    {
      field: 'email',
      backend: 'the server',
      status: 422,
      path: 'email',
      message: 'There is already an account with this email.',
    },
  ])('AC-15: a $field that $backend refuses is named at its field', async (refusal) => {
    const { status, path, message } = refusal;
    server.use(
      http.post('*/users/add', () =>
        HttpResponse.json({ errors: [{ path, message: 'taken' }] }, { status }),
      ),
    );
    const { user } = await renderRegister();

    await fillForm(user);
    await user.press(screen.getByRole('button', { name: 'Continue' }));

    expect(await screen.findByText(message)).toBeOnTheScreen();
    expect(screen.queryByText('Some of the information you entered is invalid.')).toBeNull();
    expect(mockNavigation.navigate).not.toHaveBeenCalled();
  });

  test('mismatched passwords show the mismatch error and send no request', async () => {
    const requests = jest.fn(() => HttpResponse.json({ id: 1 }, { status: 201 }));
    server.use(http.post('*/users/add', requests));
    const { user } = await renderRegister();

    await fillForm(user, { confirmPassword: `${VALID_FORM.password}-typo` });
    await user.press(screen.getByRole('button', { name: 'Continue' }));

    expect(await screen.findByText('Passwords do not match.')).toBeOnTheScreen();
    expect(requests).not.toHaveBeenCalled();
    expect(mockNavigation.navigate).not.toHaveBeenCalled();
  });

  test('a server error keeps the user on the form and shows the mapped message', async () => {
    server.use(
      http.post('*/users/add', () => HttpResponse.json({ message: 'boom' }, { status: 500 })),
    );
    const { user } = await renderRegister();

    await fillForm(user);
    await user.press(screen.getByRole('button', { name: 'Continue' }));

    expect(
      await screen.findByText('Something went wrong on our side. Please try again later.'),
    ).toBeOnTheScreen();
    expect(mockNavigation.navigate).not.toHaveBeenCalled();
  });

  test('the header back button goes back', async () => {
    const { user } = await renderRegister();

    await user.press(screen.getByRole('button', { name: 'Back' }));

    expect(mockNavigation.goBack).toHaveBeenCalledTimes(1);
  });

  test.each([
    ['Terms of service', ENV.TERMS_URL],
    ['Privacy policy', ENV.PRIVACY_POLICY_URL],
  ])('the "%s" link opens its page', async (name, url) => {
    jest.spyOn(Linking, 'canOpenURL').mockResolvedValue(true);
    const openURL = jest.spyOn(Linking, 'openURL').mockResolvedValue(undefined);
    const { user } = await renderRegister();

    await user.press(screen.getByRole('link', { name }));

    await waitFor(() => {
      expect(openURL).toHaveBeenCalledWith(url);
    });
  });

  test('AC-14: says that signing up accepts the terms and the privacy policy', async () => {
    await renderRegister();

    expect(
      screen.getByText(
        'By creating an account, you accept the terms of service and the privacy policy.',
      ),
    ).toBeOnTheScreen();
    expect(screen.getAllByRole('link')).toHaveLength(2);
  });
});
