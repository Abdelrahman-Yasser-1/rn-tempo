import { screen } from '@testing-library/react-native';
import type { ReactElement } from 'react';
import type * as Unistyles from 'react-native-unistyles';

import { i18n } from '@services/i18n/i18n';
import { Button, Text } from '@shared/components';
import { useRtl } from '@shared/hooks';
import { renderWithProviders } from '@test-utils/renderWithProviders';

import { PreviewTile } from './PreviewTile';

const unistyles = jest.requireMock<typeof Unistyles>('react-native-unistyles');
const themeSpy = jest.fn();

beforeEach(() => {
  // The mock of the library draws nothing.
  jest.spyOn(unistyles, 'ScopedTheme').mockImplementation(({ name, children }) => {
    themeSpy(name);
    return children as ReactElement;
  });
});

afterEach(() => {
  jest.restoreAllMocks();
});

function Example() {
  return (
    <>
      <Text tx="errorState.retry" />
      <Text>{useRtl() ? 'mirrored' : 'not mirrored'}</Text>
    </>
  );
}

// An example in a tile is only for looking, so a screen reader skips it.
const DRAWN = { includeHiddenElements: true };

const onOpen = jest.fn();

const renderTiles = async () =>
  renderWithProviders(
    <>
      <PreviewTile theme="sapphireDark" language="ar" caption="sapphireDark" onOpen={onOpen}>
        <Example />
      </PreviewTile>
      <PreviewTile language="de">
        <Example />
      </PreviewTile>
    </>,
  );

describe('PreviewTile', () => {
  it('AC-2: draws each example in its own theme and language', async () => {
    await renderTiles();
    expect(themeSpy).toHaveBeenCalledWith('sapphireDark');
    // A tile without a theme has the one of the app.
    expect(themeSpy).not.toHaveBeenCalledWith('light');
    expect(screen.getByText('إعادة المحاولة', DRAWN)).toBeOnTheScreen();
    expect(screen.getByText('Erneut versuchen')).toBeOnTheScreen();
  });

  it('AC-2: a tile with a caption opens, and its example cannot be used', async () => {
    const onPress = jest.fn();
    const { user } = await renderWithProviders(
      <PreviewTile language="en" caption="sapphire" onOpen={onOpen}>
        <Button title="Inside" onPress={onPress} />
      </PreviewTile>,
    );
    expect(screen.queryByRole('button', { name: 'Inside' })).not.toBeOnTheScreen();
    await user.press(screen.getByRole('button', { name: 'sapphire' }));
    expect(onOpen).toHaveBeenCalledTimes(1);
    expect(onPress).not.toHaveBeenCalled();
  });

  it('AC-7: a tile with a caption and nothing to open can be used', async () => {
    const onPress = jest.fn();
    const { user } = await renderWithProviders(
      <PreviewTile language="en" caption="sapphire">
        <Button title="Inside" onPress={onPress} />
      </PreviewTile>,
    );
    expect(screen.getByText('sapphire')).toBeOnTheScreen();
    await user.press(screen.getByRole('button', { name: 'Inside' }));
    expect(onPress).toHaveBeenCalledTimes(1);
  });

  it('AC-3: mirrors an Arabic example only', async () => {
    await renderTiles();
    expect(screen.getAllByText('mirrored', DRAWN)).toHaveLength(1);
    expect(screen.getAllByText('not mirrored', DRAWN)).toHaveLength(1);
  });

  it('AC-4: leaves the language of the app alone', async () => {
    await renderTiles();
    expect(i18n.language).toBe('en');
  });

  it('AC-5: shows the error of a broken example, and the others go on', async () => {
    const Broken = () => {
      throw new Error('No data');
    };
    jest.spyOn(console, 'error').mockImplementation(jest.fn());
    await renderWithProviders(
      <>
        <PreviewTile language="en">
          <Broken />
        </PreviewTile>
        <PreviewTile language="en">
          <Text>Fine</Text>
        </PreviewTile>
      </>,
    );
    expect(screen.getByText('Fine')).toBeOnTheScreen();
    expect(screen.getByText('This screen ran into a problem')).toBeOnTheScreen();
  });
});
