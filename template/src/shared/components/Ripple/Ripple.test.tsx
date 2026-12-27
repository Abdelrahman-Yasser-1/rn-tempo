import { screen } from '@testing-library/react-native';
import { Platform } from 'react-native';

import { usePressFeedback } from '@shared/hooks';
import { renderWithProviders } from '@test-utils/renderWithProviders';

import { Ripple } from './Ripple';

function Control() {
  const { press } = usePressFeedback();
  return <Ripple press={press} color="#ffffff" testID="ripple" />;
}

afterEach(() => {
  jest.restoreAllMocks();
});

describe('Ripple', () => {
  it('AC-4: draws a layer inside the control on Android', async () => {
    jest.replaceProperty(Platform, 'OS', 'android');
    await renderWithProviders(<Control />);
    // eslint-disable-next-line rn-tempo/discouraged-syntax -- a layer that nobody hears about
    expect(screen.getByTestId('ripple', { includeHiddenElements: true })).toHaveProp(
      'pointerEvents',
      'none',
    );
  });

  it('AC-4: draws nothing on an iPhone, where the control gets smaller', async () => {
    jest.replaceProperty(Platform, 'OS', 'ios');
    await renderWithProviders(<Control />);
    // eslint-disable-next-line rn-tempo/discouraged-syntax -- a layer that nobody hears about
    expect(screen.queryByTestId('ripple', { includeHiddenElements: true })).not.toBeOnTheScreen();
  });
});
