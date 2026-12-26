import { screen } from '@testing-library/react-native';

import { renderWithProviders } from '@test-utils/renderWithProviders';

import { HelpRow } from './HelpRow';

const mockNavigation = { navigate: jest.fn() };
jest.mock('@react-navigation/native', () => ({
  ...jest.requireActual<Record<string, unknown>>('@react-navigation/native'),
  useNavigation: () => mockNavigation,
}));

test('AC-10: the row in Settings opens the questions', async () => {
  const { user } = await renderWithProviders(<HelpRow />, { language: 'ar' });

  await user.press(screen.getByRole('button', { name: 'المساعدة' }));

  expect(mockNavigation.navigate).toHaveBeenCalledWith('Help');
});
