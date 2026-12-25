import { act, screen } from '@testing-library/react-native';
import type { ComponentType } from 'react';
import { AccessibilityInfo, Text, type ViewProps } from 'react-native';

import { renderWithProviders } from '@test-utils/renderWithProviders';

import { GlassSurface } from './GlassSurface';

const mockGlass = { isSupported: true };

jest.mock('@callstack/liquid-glass', () => {
  const { View } = jest.requireActual<{ View: ComponentType<ViewProps> }>('react-native');
  return {
    get isLiquidGlassSupported() {
      return mockGlass.isSupported;
    },
    LiquidGlassView: (props: ViewProps) => <View accessibilityHint="glass" {...props} />,
  };
});

const reduceTransparency = (isReduced: boolean) => {
  jest.spyOn(AccessibilityInfo, 'isReduceTransparencyEnabled').mockResolvedValue(isReduced);
};

const renderSurface = async () => {
  await renderWithProviders(
    <GlassSurface tint="primary" interactive>
      <Text>Content</Text>
    </GlassSurface>,
  );
  await act(async () => {
    await Promise.resolve();
  });
};

describe('GlassSurface', () => {
  beforeEach(() => {
    mockGlass.isSupported = true;
    reduceTransparency(false);
  });

  it('AC-G-1: is glass where the phone supports it, in the colors of the app theme', async () => {
    await renderSurface();
    expect(screen.getByHintText('glass')).toHaveProp('colorScheme', 'light');
    expect(screen.getByHintText('glass')).toHaveProp('interactive', true);
    expect(screen.getByText('Content')).toBeOnTheScreen();
  });

  it('AC-M-1: has no glass while something around it fades', async () => {
    const { rerender } = await renderWithProviders(<GlassSurface isInPlace={false} />);
    expect(screen.getByHintText('glass')).toHaveProp('effect', 'none');
    await rerender(<GlassSurface isInPlace />);
    expect(screen.getByHintText('glass')).toHaveProp('effect', 'regular');
  });

  it('AC-G-4: is solid while Reduce Transparency is on', async () => {
    reduceTransparency(true);
    await renderSurface();
    expect(screen.queryByHintText('glass')).not.toBeOnTheScreen();
    expect(screen.getByText('Content')).toBeOnTheScreen();
  });

  it('AC-G-4: turns solid when Reduce Transparency is switched on later', async () => {
    let change: ((isReduced: boolean) => void) | undefined;
    jest.spyOn(AccessibilityInfo, 'addEventListener').mockImplementation((event, listener) => {
      if (event === 'reduceTransparencyChanged') {
        change = listener;
      }
      return { remove: jest.fn() };
    });
    await renderSurface();
    expect(screen.getByHintText('glass')).toBeOnTheScreen();
    await act(() => {
      change?.(true);
    });
    expect(screen.queryByHintText('glass')).not.toBeOnTheScreen();
  });

  it('AC-G-2: is solid on phones without glass', async () => {
    mockGlass.isSupported = false;
    await renderSurface();
    expect(screen.queryByHintText('glass')).not.toBeOnTheScreen();
    expect(screen.getByText('Content')).toBeOnTheScreen();
  });
});
