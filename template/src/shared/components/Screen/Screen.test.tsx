// The safe-area container has no role, so its testID is the only handle on it.
/* eslint-disable rn-tempo/discouraged-syntax -- safe-area container: testID is the only handle */

import { fireEvent, screen } from '@testing-library/react-native';
import { Text } from 'react-native';
import type * as Unistyles from 'react-native-unistyles';

import { Header } from '@shared/components/Header';
import { renderWithProviders } from '@test-utils/renderWithProviders';
import { appThemes } from '@theme/index';

import { Screen } from './Screen';

describe('Screen', () => {
  // The safe-area view belongs to another library, so Unistyles cannot give it the theme of a part.
  it('takes its background from the theme of the part it is in', async () => {
    const unistyles = jest.requireMock<typeof Unistyles>('react-native-unistyles');
    const spy = jest.spyOn(unistyles, 'useUnistyles').mockReturnValue({
      theme: appThemes.sapphireDark,
    } as ReturnType<typeof Unistyles.useUnistyles>);
    await renderWithProviders(<Screen testID="screen" />);
    expect(screen.getByTestId('screen')).toHaveStyle({
      backgroundColor: appThemes.sapphireDark.colors.background,
    });
    spy.mockRestore();
  });

  it('renders its children inside a safe-area container', async () => {
    await renderWithProviders(
      <Screen testID="screen">
        <Text>Body</Text>
      </Screen>,
    );
    expect(screen.getByTestId('screen')).toHaveProp('edges', {
      top: 'additive',
      bottom: 'off',
      left: 'off',
      right: 'off',
    });
    expect(screen.getByText('Body')).toBeOnTheScreen();
  });

  it('honours custom safe-area edges', async () => {
    await renderWithProviders(
      <Screen testID="screen" safeAreaEdges={['bottom']}>
        <Text>Body</Text>
      </Screen>,
    );
    expect(screen.getByTestId('screen')).toHaveProp('edges', {
      top: 'off',
      bottom: 'off',
      left: 'off',
      right: 'off',
    });
  });

  it('wraps children in a scroll view for the scroll preset', async () => {
    await renderWithProviders(
      <Screen preset="scroll" testID="screen">
        <Text>Long content</Text>
      </Screen>,
    );
    expect(screen.getByText('Long content')).toBeOnTheScreen();
  });

  it.each(['fixed', 'scroll', 'list'] as const)(
    'shows its header on a %s screen',
    async (preset) => {
      await renderWithProviders(
        <Screen preset={preset} header={<Text>Title</Text>} testID="screen">
          <Text>Body</Text>
        </Screen>,
      );
      expect(screen.getByText('Title')).toBeOnTheScreen();
      expect(screen.getByText('Body')).toBeOnTheScreen();
    },
  );

  it('starts a picture at the very top, and gives the header its ground when the page scrolls', async () => {
    const draw = (isUnderHeader: boolean) => (
      <Screen
        preset="scroll"
        underHeader={isUnderHeader}
        header={<Header variant="transparent" onBack={jest.fn()} />}
        testID="screen"
      />
    );
    const { rerender } = await renderWithProviders(draw(true));
    expect(screen.getByTestId('screen')).toHaveProp(
      'edges',
      expect.objectContaining({ top: 'off' }),
    );
    expect(screen.getByTestId('screen.header-ground')).toHaveStyle({ opacity: 0 });

    await rerender(draw(false));
    expect(screen.queryByTestId('screen.header-ground')).not.toBeOnTheScreen();
  });

  it.each([false, true])('shows no scroll bar on a page (keyboard aware: %s)', async (isAware) => {
    await renderWithProviders(
      <Screen preset="scroll" keyboardAware={isAware} testID="screen">
        <Text>Body</Text>
      </Screen>,
    );
    expect(screen.getByTestId('screen.scroll')).toHaveProp('showsVerticalScrollIndicator', false);
  });

  it('renders a keyboard-aware scroll screen', async () => {
    await renderWithProviders(
      <Screen preset="scroll" keyboardAware testID="screen">
        <Text>Form</Text>
      </Screen>,
    );
    expect(screen.getByText('Form')).toBeOnTheScreen();
  });

  it('renders a keyboard-aware fixed screen', async () => {
    await renderWithProviders(
      <Screen keyboardAware testID="screen">
        <Text>Fixed form</Text>
      </Screen>,
    );
    expect(screen.getByText('Fixed form')).toBeOnTheScreen();
  });

  it.each([true, false])(
    'AC-11: dragging down closes the keyboard (keyboard aware: %s)',
    async (isKeyboardAware) => {
      await renderWithProviders(
        <Screen preset="scroll" keyboardAware={isKeyboardAware} testID="screen">
          <Text>Form</Text>
        </Screen>,
      );
      expect(screen.getByTestId('screen.scroll')).toHaveProp('keyboardDismissMode', 'interactive');
    },
  );

  it('AC-11: keeps room for the button of the form above the keyboard', async () => {
    await renderWithProviders(
      <Screen preset="scroll" keyboardAware testID="screen">
        <Text>Form</Text>
      </Screen>,
    );
    // The gap, a button of an iPhone and the space below it.
    expect(screen.getByTestId('screen.scroll')).toHaveProp('bottomOffset', 12 + 44 + 24);
  });

  it('AC-8: keeps the next field in sight, above the button that stays', async () => {
    await renderWithProviders(
      <Screen preset="scroll" keyboardAware footer={{ main: <Text>Sign in</Text> }} testID="screen">
        <Text>Form</Text>
      </Screen>,
    );
    expect(screen.getByText('Sign in')).toBeOnTheScreen();
    expect(screen.getByTestId('screen.scroll')).toHaveProp('bottomOffset', 126);
  });

  describe('with a large title', () => {
    const page = () => (
      <Screen
        preset="scroll"
        largeTitle="Settings"
        header={<Header title="Settings" testID="header" />}
        testID="screen"
      >
        <Text>Body</Text>
      </Screen>
    );
    const barTitle = () => screen.getByTestId('header.title', { includeHiddenElements: true });

    it('AC-6: has one title for a screen reader, the large one', async () => {
      await renderWithProviders(page());
      expect(screen.getAllByRole('header')).toHaveLength(1);
      expect(screen.getByTestId('screen.title')).toHaveTextContent('Settings');
    });

    it('AC-6: hides the title of the bar until the large one is gone', async () => {
      const { rerender } = await renderWithProviders(page());
      expect(barTitle().parent).toHaveStyle({ opacity: 0 });
      await fireEvent(screen.getByTestId('screen.title'), 'layout', {
        nativeEvent: { layout: { height: 40 } },
      });
      await fireEvent.scroll(screen.getByTestId('screen.scroll'), {
        nativeEvent: { contentOffset: { y: 40 } },
      });
      await rerender(page());
      expect(barTitle().parent).toHaveStyle({ opacity: 1 });
      expect(screen.getByTestId('screen.title').parent).toHaveStyle({ opacity: 0 });
    });
  });
});
