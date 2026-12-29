import { useNavigation, useRoute } from '@react-navigation/native';
import { screen } from '@testing-library/react-native';
import type { ReactElement } from 'react';
import { StatusBar } from 'react-native';
import type * as Unistyles from 'react-native-unistyles';

import { i18n } from '@services/i18n/i18n';
import { Screen, Text } from '@shared/components';
import { renderWithProviders } from '@test-utils/renderWithProviders';
import { appThemes, buildTypography } from '@theme/index';

import { ComponentPreviewScreen } from './ComponentPreviewScreen';

jest.mock('@react-navigation/native', () => ({
  ...jest.requireActual<object>('@react-navigation/native'),
  useNavigation: jest.fn(),
  useRoute: jest.fn(),
}));

function mockRetry() {
  return <Text tx="errorState.retry" />;
}
function mockNumber() {
  return <Text>42</Text>;
}
function mockPage() {
  return <Screen />;
}
// Metro finds the story files, and Jest has no `require.context`.
jest.mock('@features/component-preview/utils/storyFiles', () => ({
  STORY_PATHS: ['./shared/components/Demo/Demo.stories.tsx'],
  loadStoryFile: () => ({
    default: { title: 'Demo' },
    Usual: { render: mockRetry },
    WithNumber: { render: mockNumber },
    WholePage: { render: mockPage },
  }),
}));

const unistyles = jest.requireMock<typeof Unistyles>('react-native-unistyles');
const drawnThemes = jest.fn();

// An example in a tile is only for looking, so a screen reader skips it.
const DRAWN = { includeHiddenElements: true };

const setUp = async (path = './shared/components/Demo/Demo.stories.tsx') => {
  const navigation = { goBack: jest.fn(), navigate: jest.fn() };
  jest.mocked(useNavigation).mockReturnValue(navigation);
  jest.mocked(useRoute).mockReturnValue({ key: 'a', name: 'ComponentPreview', params: { path } });
  return { navigation, ...(await renderWithProviders(<ComponentPreviewScreen />)) };
};

beforeEach(() => {
  drawnThemes.mockClear();
  // The mock of the library draws nothing.
  jest.spyOn(unistyles, 'ScopedTheme').mockImplementation(({ name, children }) => {
    drawnThemes(name);
    return children as ReactElement;
  });
});

afterEach(() => {
  jest.restoreAllMocks();
});

describe('ComponentPreviewScreen', () => {
  it('AC-1: opens on the first example and shows another one', async () => {
    const { user } = await setUp();
    expect(screen.getByText('Demo')).toBeOnTheScreen();
    expect(screen.getAllByText('Try again')).toHaveLength(1);

    await user.press(screen.getByRole('button', { name: 'With number' }));
    expect(screen.getByText('42')).toBeOnTheScreen();
    expect(screen.queryByText('Try again')).not.toBeOnTheScreen();
  });

  it('AC-2: shows the example in every theme', async () => {
    const { user } = await setUp();
    drawnThemes.mockClear();
    await user.press(screen.getByText('Themes'));
    expect(screen.getAllByText('Try again', DRAWN)).toHaveLength(8);
    for (const theme of Object.keys(appThemes)) {
      expect(drawnThemes).toHaveBeenCalledWith(theme);
    }
  });

  it('keeps the status bar of the page when an example has one of its own', async () => {
    const push = jest.spyOn(StatusBar, 'pushStackEntry');
    const unistylesTheme = jest.spyOn(unistyles, 'useUnistyles');
    const { user } = await setUp();
    await user.press(screen.getByRole('button', { name: 'Whole page' }));
    // The last tile is a dark one.
    unistylesTheme.mockReturnValue({
      theme: appThemes.orchidDark,
    } as ReturnType<typeof unistyles.useUnistyles>);
    await user.press(screen.getByText('Themes'));
    expect(push).toHaveBeenCalledWith(expect.objectContaining({ barStyle: 'light-content' }));
    expect(push).toHaveBeenLastCalledWith(expect.objectContaining({ barStyle: 'dark-content' }));
  });

  it('keeps the field of an example above the keyboard', async () => {
    await setUp();
    // eslint-disable-next-line rn-tempo/discouraged-syntax -- a scroll view has no role
    expect(screen.getByTestId('component-preview-screen.scroll')).toHaveProp('bottomOffset');
  });

  it('AC-2: shows the example in every language', async () => {
    const { user } = await setUp();
    await user.press(screen.getByText('Languages'));
    for (const text of [
      'Try again',
      'إعادة المحاولة',
      'Reintentar',
      'Erneut versuchen',
      'Réessayer',
    ]) {
      expect(screen.getByText(text, DRAWN)).toBeOnTheScreen();
    }
  });

  it('AC-2: opens one tile alone, with its language', async () => {
    const { user } = await setUp();
    await user.press(screen.getByText('Languages'));
    await user.press(screen.getByRole('button', { name: 'Deutsch' }));
    expect(screen.getByText('Erneut versuchen')).toBeOnTheScreen();
    expect(screen.queryByText('Try again')).not.toBeOnTheScreen();
  });

  it('AC-2: shows one example in a theme and a language', async () => {
    const setTheme = jest.spyOn(unistyles.UnistylesRuntime, 'setTheme');
    const { user } = await setUp();
    await user.press(screen.getByRole('button', { name: 'sapphireDark' }));
    expect(setTheme).toHaveBeenLastCalledWith('sapphireDark');
    await user.press(screen.getByRole('button', { name: 'العربية' }));
    expect(screen.getByText('إعادة المحاولة')).toBeOnTheScreen();
  });

  it('AC-2: opens a tile with its theme', async () => {
    const setTheme = jest.spyOn(unistyles.UnistylesRuntime, 'setTheme');
    const { user } = await setUp();
    await user.press(screen.getByText('Themes'));
    await user.press(screen.getByRole('button', { name: 'orchidDark' }));
    expect(setTheme).toHaveBeenLastCalledWith('orchidDark');
    expect(screen.getAllByText('Try again')).toHaveLength(1);
  });

  it('AC-4: shows a text size, and gives the person their own back', async () => {
    const updateTheme = jest.spyOn(unistyles.UnistylesRuntime, 'updateTheme');
    const sizeNow = () => {
      const change = updateTheme.mock.lastCall?.[1];
      return change?.(appThemes.light).typography.body.fontSize;
    };
    const { user, unmount } = await setUp();
    expect(updateTheme).not.toHaveBeenCalled();

    await user.press(screen.getByText('130%'));
    expect(sizeNow()).toBe(buildTypography(1.3).body.fontSize);
    await unmount();
    expect(sizeNow()).toBe(buildTypography(1).body.fontSize);
    expect(i18n.language).toBe('en');
  });

  it('says so when there is no such component', async () => {
    await setUp('./gone.stories.tsx');
    expect(screen.getByText('No component found')).toBeOnTheScreen();
  });

  it('goes back', async () => {
    const { navigation, user } = await setUp();
    await user.press(screen.getByRole('button', { name: 'Back' }));
    expect(navigation.goBack).toHaveBeenCalledTimes(1);
  });
});
