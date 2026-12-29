import { screen } from '@testing-library/react-native';

import { SLIDES, type Slide } from '@features/onboarding/constants';
import { renderWithProviders } from '@test-utils/renderWithProviders';

import { SlideView } from './SlideView';

const [slide, language] = SLIDES as readonly [Slide, Slide, ...Slide[]];

describe('SlideView', () => {
  it('shows the title as a heading, and the text', async () => {
    await renderWithProviders(<SlideView slide={slide} isActive />);
    expect(screen.getByRole('header', { name: 'Welcome' })).toBeOnTheScreen();
    expect(
      screen.getByText('A production-ready starting point for your next app.'),
    ).toBeOnTheScreen();
  });

  it('AC-8: keeps the words on the cards from a screen reader', async () => {
    await renderWithProviders(<SlideView slide={language} isActive />);
    expect(screen.queryByText('Bonjour')).not.toBeOnTheScreen();
    expect(screen.getByText('Bonjour', { includeHiddenElements: true })).toBeOnTheScreen();
  });
});
