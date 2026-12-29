import type { Meta, StoryObj } from '@storybook/react-native';
import { action } from 'storybook/actions';

import { HeaderButton } from './HeaderButton';

const meta = {
  title: 'Navigation/HeaderButton',
  component: HeaderButton,
  args: { icon: 'bell', accessibilityLabel: 'Notifications', onPress: action('onPress') },
  argTypes: { count: { control: 'number' } },
} satisfies Meta<typeof HeaderButton>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Playground: Story = {};

export const WithDot: Story = {
  args: { accessibilityLabel: 'Notifications, 2 unread', count: 2 },
};
