import { useNavigation } from '@react-navigation/native';
import { screen } from '@testing-library/react-native';

import { renderWithProviders } from '@test-utils/renderWithProviders';

import { ComponentListScreen } from './ComponentListScreen';

jest.mock('@react-navigation/native', () => ({
  ...jest.requireActual<object>('@react-navigation/native'),
  useNavigation: jest.fn(),
}));
// Metro finds the story files, and Jest has no `require.context`.
jest.mock('@features/component-preview/utils/storyFiles', () => ({
  STORY_PATHS: [
    './shared/components/Badge/Badge.stories.tsx',
    './features/auth/components/AuthLayout/AuthLayout.stories.tsx',
  ],
}));

const setUp = async () => {
  const navigation = { goBack: jest.fn(), navigate: jest.fn() };
  jest.mocked(useNavigation).mockReturnValue(navigation);
  return { navigation, ...(await renderWithProviders(<ComponentListScreen />)) };
};

describe('ComponentListScreen', () => {
  it('AC-1: lists the components by group and opens one', async () => {
    const { navigation, user } = await setUp();
    expect(screen.getByText('Shared')).toBeOnTheScreen();
    expect(screen.getByText('auth')).toBeOnTheScreen();

    await user.press(screen.getByRole('button', { name: 'Badge' }));
    expect(navigation.navigate).toHaveBeenCalledWith('ComponentPreview', {
      path: './shared/components/Badge/Badge.stories.tsx',
    });
  });

  it('AC-1: finds a component by its name', async () => {
    const { user } = await setUp();
    await user.type(screen.getByLabelText('Search components'), 'auth');
    expect(screen.getByRole('button', { name: 'AuthLayout' })).toBeOnTheScreen();
    expect(screen.queryByRole('button', { name: 'Badge' })).not.toBeOnTheScreen();
  });

  it('says so when no component has the name', async () => {
    const { user } = await setUp();
    await user.type(screen.getByLabelText('Search components'), 'zzz');
    expect(screen.getByText('No component found')).toBeOnTheScreen();
  });

  it('goes back', async () => {
    const { navigation, user } = await setUp();
    await user.press(screen.getByRole('button', { name: 'Back' }));
    expect(navigation.goBack).toHaveBeenCalledTimes(1);
  });
});
