import type { Meta, StoryObj } from '@storybook/react-native';

import { ApiError } from '@services/http/errors';

import { LoadFailed } from './LoadFailed';

const noop = () => {
  // The story has nothing to load.
};

const meta = {
  title: 'Feedback/LoadFailed',
  component: LoadFailed,
  args: { onRetry: noop },
} satisfies Meta<typeof LoadFailed>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = {};

export const Offline: Story = {
  args: { error: new ApiError({ code: 'NETWORK', message: 'Offline' }) },
};
