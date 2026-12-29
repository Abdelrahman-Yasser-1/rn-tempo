import { fireEvent, screen, waitFor } from '@testing-library/react-native';
import { Text } from 'react-native';

import { useNetworkStore } from '@services/network/network';
import { useReducedMotion } from '@shared/hooks/useReducedMotion';
import { actAsync } from '@test-utils/act';
import { renderWithProviders } from '@test-utils/renderWithProviders';

import { Image } from './Image';

jest.mock('@shared/hooks/useReducedMotion');
const mockReducedMotion = jest.mocked(useReducedMotion);

beforeEach(() => {
  mockReducedMotion.mockReturnValue(false);
  useNetworkStore.setState({ isConnected: true, isInternetReachable: true });
});

const SOURCE = { uri: 'https://example.com/photo.png' };

/** Fails the native load; FastImage reports it through its `onFastImageError` prop. */
async function failNativeLoad() {
  // The image container is hidden from screen readers until it fails, so testID is the handle.
  // eslint-disable-next-line rn-tempo/discouraged-syntax -- decorative native view: testID is the only handle
  const nativeImage = screen.getByTestId('pic.image', { includeHiddenElements: true });
  await fireEvent(nativeImage, 'fastImageError');
}

/** Test ids of decorative, screen-reader-hidden views are the only handle on them. */
/* eslint-disable rn-tempo/discouraged-syntax -- decorative views have no accessible role */
const getHidden = (id: string) => screen.getByTestId(id, { includeHiddenElements: true });
const queryHidden = (id: string) => screen.queryByTestId(id, { includeHiddenElements: true });
/* eslint-enable rn-tempo/discouraged-syntax -- end of the block disabled above */

describe('Image', () => {
  it('AC-9: shows a drawing on the color of its ground while a transparent picture loads', async () => {
    await renderWithProviders(<Image source={SOURCE} transparent width={48} testID="pic" />);
    expect(getHidden('pic.waiting')).toBeOnTheScreen();
    expect(queryHidden('pic.loading')).not.toBeOnTheScreen();

    await fireEvent(getHidden('pic.image'), 'fastImageLoad');
    expect(queryHidden('pic.waiting')).not.toBeOnTheScreen();
  });

  it.each([
    [false, 'fade'],
    [true, 'none'],
  ])('AC-9: with reduced motion %s, a picture appears with: %s', async (isReduced, transition) => {
    mockReducedMotion.mockReturnValue(isReduced);
    await renderWithProviders(<Image source={SOURCE} testID="pic" />);
    expect(getHidden('pic.image')).toHaveProp('transition', transition);
  });

  it('AC-10: asks for nothing when there is no address', async () => {
    await renderWithProviders(<Image source={{ uri: '' }} testID="pic" />);
    expect(getHidden('pic.fallback')).toBeOnTheScreen();
    expect(queryHidden('pic.image')).not.toBeOnTheScreen();
  });

  it('AC-10: tells a screen reader that a picture is missing', async () => {
    await renderWithProviders(<Image source={SOURCE} testID="pic" accessibilityLabel="Chair" />);
    await failNativeLoad();
    expect(screen.getByRole('image', { name: 'Chair, picture not available' })).toBeOnTheScreen();
  });

  it('AC-10: loads a failed picture again when the connection is back', async () => {
    await renderWithProviders(<Image source={SOURCE} testID="pic" />);
    await failNativeLoad();
    expect(queryHidden('pic.image')).not.toBeOnTheScreen();

    await actAsync(() => {
      useNetworkStore.setState({ isConnected: false });
    });
    expect(queryHidden('pic.image')).not.toBeOnTheScreen();
    await actAsync(() => {
      useNetworkStore.setState({ isConnected: true });
    });
    expect(getHidden('pic.image')).toBeOnTheScreen();
  });

  it('AC-10: lets a person load a failed picture again, when asked to', async () => {
    const { user } = await renderWithProviders(
      <Image source={SOURCE} retryable testID="pic" accessibilityLabel="Chair" />,
    );
    await failNativeLoad();
    await user.press(
      screen.getByRole('button', { name: 'Chair, picture not available. Load it again' }),
    );
    expect(getHidden('pic.image')).toBeOnTheScreen();
    expect(screen.getByRole('image', { name: 'Chair' })).toBeOnTheScreen();
  });

  it('is an informative image when given an accessibilityLabel', async () => {
    await renderWithProviders(<Image source={SOURCE} accessibilityLabel="Sunset" />);
    expect(screen.getByRole('image', { name: 'Sunset' })).toBeOnTheScreen();
  });

  it('is hidden from screen readers when decorative', async () => {
    // Decorative images have no role, so the container is only reachable by testID.

    await renderWithProviders(<Image source={SOURCE} testID="pic" />);
    // eslint-disable-next-line rn-tempo/discouraged-syntax -- decorative element: testID is the only handle
    expect(screen.getByTestId('pic', { includeHiddenElements: true })).toHaveProp(
      'accessibilityElementsHidden',
      true,
    );
  });

  it('applies the requested size to its container', async () => {
    await renderWithProviders(
      <Image source={SOURCE} width={120} height={80} accessibilityLabel="A" />,
    );
    expect(screen.getByRole('image', { name: 'A' })).toHaveStyle({ width: 120, height: 80 });
  });

  it('swaps in the default fallback icon when loading fails', async () => {
    await renderWithProviders(<Image source={SOURCE} testID="pic" accessibilityLabel="Broken" />);
    await failNativeLoad();
    // eslint-disable-next-line rn-tempo/discouraged-syntax -- fallback wrapper has no role
    const fallback = await screen.findByTestId('pic.fallback', { includeHiddenElements: true });
    expect(fallback).toBeOnTheScreen();
    expect(screen.getByRole('image', { name: /^Broken/ })).toBeOnTheScreen();
  });

  it('renders a custom fallback when provided', async () => {
    await renderWithProviders(
      <Image
        source={SOURCE}
        testID="pic"
        accessibilityLabel="Broken"
        fallback={<Text>No photo</Text>}
      />,
    );
    await failNativeLoad();
    expect(await screen.findByText('No photo')).toBeOnTheScreen();
  });

  it('shows a loading placeholder until the image loads', async () => {
    await renderWithProviders(<Image source={SOURCE} testID="pic" accessibilityLabel="Sunset" />);
    expect(getHidden('pic.loading')).toBeOnTheScreen();

    await fireEvent(getHidden('pic.image'), 'fastImageLoad');
    await waitFor(() => {
      expect(queryHidden('pic.loading')).not.toBeOnTheScreen();
    });
  });

  it.each([
    [48, false],
    [96, true],
  ])('AC-13: at %d points wide, shimmers while it loads: %s', async (width, isShimmering) => {
    await renderWithProviders(<Image source={SOURCE} width={width} height={48} testID="pic" />);
    expect(getHidden('pic.image')).toBeOnTheScreen();
    expect(queryHidden('pic.loading') !== null).toBe(isShimmering);
  });

  it('drops the placeholder and image once loading fails', async () => {
    await renderWithProviders(<Image source={SOURCE} testID="pic" accessibilityLabel="Broken" />);
    await failNativeLoad();
    await waitFor(() => {
      expect(queryHidden('pic.loading')).not.toBeOnTheScreen();
      expect(queryHidden('pic.image')).not.toBeOnTheScreen();
    });
  });

  it('resets to loading when the source changes after a failure', async () => {
    const { rerender } = await renderWithProviders(
      <Image source={SOURCE} testID="pic" accessibilityLabel="Photo" />,
    );
    await failNativeLoad();
    await waitFor(() => {
      expect(getHidden('pic.fallback')).toBeOnTheScreen();
    });

    await rerender(
      <Image
        source={{ uri: 'https://example.com/other.png' }}
        testID="pic"
        accessibilityLabel="Photo"
      />,
    );
    expect(getHidden('pic.loading')).toBeOnTheScreen();
    expect(queryHidden('pic.fallback')).not.toBeOnTheScreen();
  });
});
