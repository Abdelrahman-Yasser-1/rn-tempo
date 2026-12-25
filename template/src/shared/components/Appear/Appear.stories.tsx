import type { Meta, StoryObj } from '@storybook/react-native';
import { useState } from 'react';

import { Button } from '@shared/components/Button';
import { CardShimmer } from '@shared/components/CardShimmer';
import { Column } from '@shared/components/Column';
import { Text } from '@shared/components/Text';

import { Appear } from './Appear';
import type { AppearProps } from './types';

function Stateful(args: AppearProps) {
  const [isReady, setIsReady] = useState(args.isReady);

  return (
    <Column gap="lg">
      <Appear {...args} isReady={isReady} />
      <Button
        title={isReady ? 'Show the placeholder' : 'Show the content'}
        onPress={() => {
          setIsReady(!isReady);
        }}
      />
    </Column>
  );
}

const meta = {
  title: 'Feedback/Appear',
  component: Appear,
  args: {
    isReady: false,
    placeholder: <CardShimmer />,
    children: <Text>The content is here.</Text>,
  },
  render: (args) => <Stateful key={String(args.isReady)} {...args} />,
} satisfies Meta<typeof Appear>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Placeholder: Story = {};
export const Ready: Story = { args: { isReady: true } };
