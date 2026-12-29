import type { Meta, StoryObj } from '@storybook/react-native';
import { action } from 'storybook/actions';

import { Button, TextField } from '@shared/components';

import { AuthLayout } from './AuthLayout';

const meta = {
  title: 'Auth/AuthLayout',
  component: AuthLayout,
  parameters: { layout: 'fullscreen' },
  args: {
    title: 'Sign in',
    subtitle: 'Welcome back.',
    children: <TextField label="Username" value="" onChangeText={action('onChangeText')} />,
    action: <Button title="Sign in" fullWidth onPress={action('onPress')} />,
    moreActions: <Button title="Create account" variant="secondary" fullWidth />,
  },
} satisfies Meta<typeof AuthLayout>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Playground: Story = {};

export const WithBackButton: Story = {
  args: { title: 'Create account', onBack: action('onBack'), moreActions: undefined },
};
