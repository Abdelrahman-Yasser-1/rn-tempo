import { screen } from '@testing-library/react-native';

import { renderWithProviders } from '@test-utils/renderWithProviders';

import { PageDots } from './PageDots';

describe('PageDots', () => {
  it('names every page and marks the one on the screen', async () => {
    await renderWithProviders(<PageDots pages={['a', 'b', 'c']} activeIndex={1} />);
    expect(screen.getByLabelText('Page 2 of 3')).toBeSelected();
    expect(screen.getByLabelText('Page 1 of 3')).not.toBeSelected();
    expect(screen.getByLabelText('Page 3 of 3')).not.toBeSelected();
  });
});
