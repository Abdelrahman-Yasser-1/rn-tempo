import type { Meta, StoryObj } from '@storybook/react-native';

import { FormError } from './FormError';

const meta = {
  title: 'Forms/FormError',
  component: FormError,
  args: { message: 'Something went wrong on our side. Please try again later.' },
} satisfies Meta<typeof FormError>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Playground: Story = {};
