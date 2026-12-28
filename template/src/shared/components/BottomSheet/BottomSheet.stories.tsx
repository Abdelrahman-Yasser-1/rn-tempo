import type { Meta, StoryObj } from '@storybook/react-native';
import { useState } from 'react';
import { action } from 'storybook/actions';

import { Button } from '@shared/components/Button';
import { Text } from '@shared/components/Text';

import { BottomSheet } from './BottomSheet';
import type { BottomSheetProps } from './types';

function Stateful(args: BottomSheetProps) {
  const [isVisible, setIsVisible] = useState(false);

  return (
    <>
      <Button
        title="Open sheet"
        onPress={() => {
          setIsVisible(true);
        }}
      />
      <BottomSheet
        {...args}
        visible={isVisible}
        onClose={() => {
          setIsVisible(false);
        }}
      >
        <Text color="textSecondary">Sheet content sized to fit.</Text>
      </BottomSheet>
    </>
  );
}

const meta = {
  title: 'Overlays/BottomSheet',
  component: BottomSheet,
  args: { visible: false, title: 'Sheet title', onClose: action('onClose') },
  render: (args) => <Stateful {...args} />,
} satisfies Meta<typeof BottomSheet>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Playground: Story = {};

export const FixedSnapPoint: Story = { args: { snapPoints: ['50%'] } };

export const WithFooter: Story = {
  args: {
    footer: (
      <>
        <Button title="Confirm" fullWidth />
        <Button title="Cancel" variant="outline" fullWidth />
      </>
    ),
  },
};

export const NoTitle: Story = { args: { title: undefined } };
