import type { Meta, StoryObj } from '@storybook/react-native';

import { ListGroup } from '@shared/components/ListGroup';
import { Text } from '@shared/components/Text';

import { ListGroupRow } from './ListGroupRow';

const meta = {
  title: 'Lists/ListGroupRow',
  component: ListGroupRow,
  args: { children: <Text>Anything can be a row.</Text> },
  render: (args) => (
    <ListGroup>
      <ListGroupRow {...args} />
      <ListGroupRow {...args} />
    </ListGroup>
  ),
} satisfies Meta<typeof ListGroupRow>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = {};
