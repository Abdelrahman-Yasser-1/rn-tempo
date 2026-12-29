import { BottomSheetView, type BottomSheetModal } from '@gorhom/bottom-sheet';
import type { Meta, StoryObj } from '@storybook/react-native';
import { useRef } from 'react';

import { Button } from '@shared/components/Button';
import { SheetHeader } from '@shared/components/SheetHeader';

import { SheetModal } from './SheetModal';

function Demo() {
  const ref = useRef<BottomSheetModal>(null);

  return (
    <>
      <Button
        title="Open the sheet"
        onPress={() => {
          ref.current?.present();
        }}
      />
      <SheetModal ref={ref}>
        <BottomSheetView>
          <SheetHeader
            title="Sort by"
            onClose={() => {
              ref.current?.dismiss();
            }}
          />
        </BottomSheetView>
      </SheetModal>
    </>
  );
}

const meta = { title: 'Overlays/SheetModal', component: Demo } satisfies Meta<typeof Demo>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Playground: Story = {};
