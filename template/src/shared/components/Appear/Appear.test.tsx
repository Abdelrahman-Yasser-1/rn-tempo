import { screen } from '@testing-library/react-native';
import { Text } from 'react-native';

import { renderWithProviders } from '@test-utils/renderWithProviders';

import { Appear } from './Appear';

const appear = (isReady: boolean) => (
  <Appear isReady={isReady} placeholder={<Text>Loading</Text>} testID="appear">
    <Text>Content</Text>
  </Appear>
);

// eslint-disable-next-line rn-tempo/discouraged-syntax -- the moving view has no role of its own
const content = () => screen.getByTestId('appear');

describe('Appear', () => {
  it('shows only the placeholder until the content is ready', async () => {
    const { rerender } = await renderWithProviders(appear(false));
    expect(screen.getByText('Loading')).toBeOnTheScreen();
    expect(screen.queryByText('Content')).not.toBeOnTheScreen();
    await rerender(appear(true));
    expect(screen.queryByText('Loading')).not.toBeOnTheScreen();
    expect(screen.getByText('Content')).toBeOnTheScreen();
  });

  it('lets the content come in after a placeholder', async () => {
    const { rerender } = await renderWithProviders(appear(false));
    await rerender(appear(true));
    expect(content()).toHaveStyle({ opacity: 0 });
  });

  it('does not move content that was ready from the start', async () => {
    await renderWithProviders(appear(true));
    expect(content()).toHaveStyle({ opacity: 1 });
  });
});
