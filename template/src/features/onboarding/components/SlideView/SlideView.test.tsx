import { screen } from '@testing-library/react-native';

import { SLIDES, type Slide } from '@features/onboarding/constants';
import * as hooks from '@shared/hooks/usePop';
import { renderWithProviders } from '@test-utils/renderWithProviders';

import { SlideView } from './SlideView';

const [slide] = SLIDES as readonly [Slide, ...Slide[]];

describe('SlideView', () => {
  afterEach(() => {
    jest.restoreAllMocks();
  });

  it('shows the title as a heading, and the text', async () => {
    await renderWithProviders(<SlideView slide={slide} isActive />);
    expect(screen.getByRole('header', { name: 'Welcome' })).toBeOnTheScreen();
    expect(
      screen.getByText('A production-ready starting point for your next app.'),
    ).toBeOnTheScreen();
  });

  it('pops its icon when it becomes the slide on the screen', async () => {
    const pop = jest.spyOn(hooks, 'usePop');
    const { rerender } = await renderWithProviders(<SlideView slide={slide} isActive={false} />);
    expect(pop).toHaveBeenLastCalledWith(false);
    await rerender(<SlideView slide={slide} isActive />);
    expect(pop).toHaveBeenLastCalledWith(true);
  });
});
