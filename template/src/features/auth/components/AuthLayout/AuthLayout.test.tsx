import { screen } from '@testing-library/react-native';

import { Text } from '@shared/components';
import { renderWithProviders } from '@test-utils/renderWithProviders';

import { AuthLayout } from './AuthLayout';

/* eslint-disable rn-tempo/discouraged-syntax -- Maestro flows address the header and the logo by id */
const queryLogo = () => screen.queryByTestId('login.logo', { includeHiddenElements: true });
const queryHeader = () => screen.queryByTestId('login.header');
/* eslint-enable rn-tempo/discouraged-syntax -- end of the block disabled above */

describe('AuthLayout', () => {
  it('shows the title, the subtitle, the fields and the buttons', async () => {
    await renderWithProviders(
      <AuthLayout
        title="Sign in"
        subtitle="Welcome back"
        action={<Text>Main button</Text>}
        moreActions={<Text>Other button</Text>}
      >
        <Text>Form</Text>
      </AuthLayout>,
    );
    expect(screen.getByRole('header', { name: 'Sign in' })).toBeOnTheScreen();
    expect(screen.getByText('Welcome back')).toBeOnTheScreen();
    expect(screen.getByText('Form')).toBeOnTheScreen();
    expect(screen.getByText('Main button')).toBeOnTheScreen();
    expect(screen.getByText('Other button')).toBeOnTheScreen();
  });

  it('AC-8: starts with the logo where there is nothing to go back to', async () => {
    await renderWithProviders(<AuthLayout title="Sign in" testID="login-screen" />);
    expect(queryLogo()).toBeOnTheScreen();
    expect(queryHeader()).not.toBeOnTheScreen();
    expect(screen.queryByRole('button', { name: 'Back' })).not.toBeOnTheScreen();
  });

  it('has a back button instead of the logo on the pages after it', async () => {
    const onBack = jest.fn();
    const { user } = await renderWithProviders(
      <AuthLayout title="Create account" onBack={onBack} testID="login-screen" />,
    );
    expect(queryHeader()).toBeOnTheScreen();
    expect(queryLogo()).not.toBeOnTheScreen();
    await user.press(screen.getByRole('button', { name: 'Back' }));
    expect(onBack).toHaveBeenCalledTimes(1);
  });

  it('leaves out an empty subtitle', async () => {
    await renderWithProviders(<AuthLayout title="Sign in" subtitle="" />);
    expect(screen.getAllByText(/./)).toHaveLength(1);
  });
});
