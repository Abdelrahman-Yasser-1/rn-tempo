import type { Meta, StoryObj } from '@storybook/react-native';

import { Text } from '@shared/components/Text';

import { PressSurface } from './PressSurface';

const meta = {
  title: 'Actions/PressSurface',
  component: PressSurface,
  args: {
    accessibilityRole: 'button',
    onPress: () => {
      // Only the look of the press matters here.
    },
    children: <Text>Press me</Text>,
  },
} satisfies Meta<typeof PressSurface>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = {};
export const Disabled: Story = { args: { disabled: true } };
