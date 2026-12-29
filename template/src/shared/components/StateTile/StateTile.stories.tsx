import type { Meta, StoryObj } from '@storybook/react-native';

import { Icon } from '@shared/components/Icon';
import { STATE_ICON_SIZE } from '@shared/constants/icon';

import { StateTile } from './StateTile';

const meta = {
  title: 'Feedback/StateTile',
  component: StateTile,
  args: { children: <Icon name="wifi-off" size={STATE_ICON_SIZE} /> },
} satisfies Meta<typeof StateTile>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Playground: Story = {};
