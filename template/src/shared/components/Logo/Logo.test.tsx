import { readFileSync } from 'node:fs';
import path from 'node:path';

import { screen } from '@testing-library/react-native';

import { renderWithProviders } from '@test-utils/renderWithProviders';

import { LOGO } from './constants';
import { Logo } from './Logo';

const ICON = path.join(__dirname, '../../../assets/icons-source/svg/default.svg');

describe('Logo', () => {
  it('AC-7: is the drawing of the app icon', () => {
    const icon = readFileSync(ICON, 'utf8');
    expect(icon).toContain(LOGO.main);
    expect(icon).toContain(LOGO.accent);
  });

  it('says nothing to a screen reader unless it has a name', async () => {
    const { rerender } = await renderWithProviders(<Logo width={100} />);
    expect(screen.queryByRole('image')).not.toBeOnTheScreen();

    await rerender(<Logo width={100} accessibilityLabel="Tempo" />);
    expect(screen.getByRole('image', { name: 'Tempo' })).toBeOnTheScreen();
  });

  it('has a square tile around it', async () => {
    await renderWithProviders(<Logo tile width={76} accessibilityLabel="Tempo" />);
    expect(screen.getByRole('image', { name: 'Tempo' })).toHaveStyle({ width: 76, height: 76 });
  });
});
