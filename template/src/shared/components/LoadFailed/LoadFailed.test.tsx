import { screen } from '@testing-library/react-native';

import { ApiError } from '@services/http/errors';
import { renderWithProviders } from '@test-utils/renderWithProviders';

import { LoadFailed } from './LoadFailed';

describe('LoadFailed', () => {
  it('says that something could not load, and tries again', async () => {
    const onRetry = jest.fn();
    const { user } = await renderWithProviders(<LoadFailed onRetry={onRetry} />);

    expect(screen.getByText('Could not load')).toBeOnTheScreen();
    await user.press(screen.getByRole('button', { name: 'Try again' }));
    expect(onRetry).toHaveBeenCalledTimes(1);
  });

  it('names a missing connection, also over a title of its own', async () => {
    const error = new ApiError({ code: 'NETWORK', message: 'Offline' });
    await renderWithProviders(<LoadFailed title="No orders" error={error} onRetry={jest.fn()} />);

    expect(screen.getByText('No internet connection')).toBeOnTheScreen();
    expect(screen.queryByText('No orders')).not.toBeOnTheScreen();
  });

  it('takes a title of its own', async () => {
    await renderWithProviders(<LoadFailed title="Could not load orders" onRetry={jest.fn()} />);
    expect(screen.getByText('Could not load orders')).toBeOnTheScreen();
  });
});
