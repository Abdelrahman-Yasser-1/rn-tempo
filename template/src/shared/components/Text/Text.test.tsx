import { screen } from '@testing-library/react-native';

import { RtlContext } from '@shared/hooks/useRtl';
import { renderWithProviders } from '@test-utils/renderWithProviders';

import { Text } from './Text';

describe('Text', () => {
  it('renders its children', async () => {
    await renderWithProviders(<Text>Hello</Text>);
    expect(screen.getByText('Hello')).toBeOnTheScreen();
  });

  it('caps the font scale at 1.5 by default and allows an override', async () => {
    await renderWithProviders(
      <>
        <Text>Default</Text>
        <Text maxFontSizeMultiplier={2}>Custom</Text>
      </>,
    );
    expect(screen.getByText('Default')).toHaveProp('maxFontSizeMultiplier', 1.5);
    expect(screen.getByText('Custom')).toHaveProp('maxFontSizeMultiplier', 2);
  });

  it('lets letters hang out of its box, or Android cuts the dots of a final ya', async () => {
    await renderWithProviders(<Text>حسابي</Text>);
    expect(screen.getByText('حسابي')).toHaveStyle({ overflow: 'visible' });
  });

  it('announces display and h1-h3 variants as headings', async () => {
    await renderWithProviders(<Text variant="h1">Title</Text>);
    expect(screen.getByRole('header', { name: 'Title' })).toBeOnTheScreen();
  });

  it('keeps body text out of the heading role', async () => {
    await renderWithProviders(<Text>Body</Text>);
    expect(screen.queryByRole('header')).not.toBeOnTheScreen();
  });

  it('passes testID through', async () => {
    await renderWithProviders(<Text testID="greeting">Hi</Text>);
    expect(screen.getByText('Hi')).toHaveProp('testID', 'greeting');
  });

  it('resolves a tx key (the key itself when no translation exists)', async () => {
    // @ts-expect-error -- deliberately not a real key
    await renderWithProviders(<Text tx="common.missingKeyForTest" />);
    expect(screen.getByText('common.missingKeyForTest')).toBeOnTheScreen();
  });

  it.each([
    [true, 'left'],
    [false, 'right'],
  ] as const)(
    'AC-3: ends where its part of the screen ends (rtl: %s)',
    async (isRtl, textAlign) => {
      await renderWithProviders(
        <RtlContext value={isRtl}>
          <Text align="end">Total</Text>
        </RtlContext>,
      );
      expect(screen.getByText('Total')).toHaveStyle({ textAlign });
    },
  );
});
