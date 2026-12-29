import type { Meta, StoryObj } from '@storybook/react-native';
import { action } from 'storybook/actions';

import { Button } from '@shared/components/Button';

import { ScreenFooter } from './ScreenFooter';

const meta = {
  title: 'Layout/ScreenFooter',
  component: ScreenFooter,
  args: {
    children: <Button fullWidth title="Sign in" />,
    more: <Button fullWidth variant="secondary" title="Create account" />,
    padding: 'none',
    insetBottom: 0,
    size: { main: 0, below: 0 },
    onSizeChange: action('onSizeChange'),
  },
} satisfies Meta<typeof ScreenFooter>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Playground: Story = {};
