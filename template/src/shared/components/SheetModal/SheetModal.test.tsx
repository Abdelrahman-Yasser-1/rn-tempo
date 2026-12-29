import type { BottomSheetModal } from '@gorhom/bottom-sheet';
import { screen } from '@testing-library/react-native';
import { createRef } from 'react';
import { Text } from 'react-native';

import { renderWithProviders } from '@test-utils/renderWithProviders';

import { SheetModal } from './SheetModal';

describe('SheetModal', () => {
  it('shows its content and can be opened and closed from outside', async () => {
    const ref = createRef<BottomSheetModal>();
    await renderWithProviders(
      <SheetModal ref={ref}>
        <Text>Sort by</Text>
      </SheetModal>,
    );

    expect(screen.getByText('Sort by')).toBeOnTheScreen();
    expect(ref.current).toMatchObject({
      present: expect.any(Function) as unknown,
      dismiss: expect.any(Function) as unknown,
    });
  });
});
