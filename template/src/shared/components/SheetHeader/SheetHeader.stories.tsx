import type { Meta, StoryObj } from '@storybook/react-native';
import { action } from 'storybook/actions';

import { SheetHeader } from './SheetHeader';

const meta = {
  title: 'Overlays/SheetHeader',
  component: SheetHeader,
  args: { title: 'Sort by', onClose: action('onClose') },
} satisfies Meta<typeof SheetHeader>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Playground: Story = {};

export const LongTitle: Story = {
  args: { title: 'Choose the country that your phone number belongs to' },
};
