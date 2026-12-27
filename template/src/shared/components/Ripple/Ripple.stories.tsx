import type { Meta, StoryObj } from '@storybook/react-native';

import { Button } from '@shared/components/Button';
import { Card } from '@shared/components/Card';
import { Column } from '@shared/components/Column';
import { Text } from '@shared/components/Text';

import { Ripple } from './Ripple';

const noop = () => {
  // Only the look of the press matters here.
};

const meta = {
  title: 'Feedback/Ripple',
  component: Ripple,
} satisfies Meta<typeof Ripple>;

export default meta;
type Story = StoryObj;

export const InControls: Story = {
  render: () => (
    <Column gap="lg">
      <Button title="Press me" onPress={noop} />
      <Card onPress={noop}>
        <Text>Press this card.</Text>
      </Card>
    </Column>
  ),
};
