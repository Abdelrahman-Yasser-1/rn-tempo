import type { Meta, StoryObj } from '@storybook/react-native';

import { Text } from '@shared/components/Text';

import { GlassSurface } from './GlassSurface';

const meta = {
  title: 'Layout/GlassSurface',
  component: GlassSurface,
  args: { children: <Text>Floats over content</Text> },
} satisfies Meta<typeof GlassSurface>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Playground: Story = {};

export const Tinted: Story = {
  args: { tint: 'primary', children: <Text color="onPrimary">Main action</Text> },
};
