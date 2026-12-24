import { screen } from '@testing-library/react-native';

import { renderWithProviders } from '@test-utils/renderWithProviders';

import { FormError } from './FormError';

describe('FormError', () => {
  it('announces the message', async () => {
    await renderWithProviders(<FormError message="Try again later." />);
    expect(screen.getByRole('alert')).toHaveTextContent('Try again later.');
  });

  it('renders nothing without a message', async () => {
    await renderWithProviders(<FormError />);
    expect(screen.queryByRole('alert')).not.toBeOnTheScreen();
  });
});
