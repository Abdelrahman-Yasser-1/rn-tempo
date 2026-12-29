import type { Meta, StoryObj } from '@storybook/react-native';

import { Row } from '@shared/components/Row';

import { Logo } from './Logo';

const meta = {
  title: 'Media/Logo',
  component: Logo,
  args: { width: 116 },
} satisfies Meta<typeof Logo>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Playground: Story = {};

export const Tile: Story = {
  render: (args) => (
    <Row gap="md">
      <Logo {...args} tile width={76} />
      <Logo {...args} tile width={48} />
    </Row>
  ),
};
