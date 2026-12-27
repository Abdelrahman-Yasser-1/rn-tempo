import type { Meta, StoryObj } from '@storybook/react-native';

import { ListItem } from '@shared/components/ListItem';

import { ListGroup } from './ListGroup';

const meta = {
  title: 'Lists/ListGroup',
  component: ListGroup,
  args: {
    title: 'Preferences',
    children: (
      <>
        <ListItem title="Language" leading={{ type: 'icon', name: 'globe', tone: 'blue' }} />
        <ListItem title="Theme" leading={{ type: 'icon', name: 'moon', tone: 'purple' }} />
        <ListItem title="Text size" leading={{ type: 'icon', name: 'abc', tone: 'orange' }} />
      </>
    ),
  },
} satisfies Meta<typeof ListGroup>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = {};
export const WithoutTitle: Story = { args: { title: undefined } };
