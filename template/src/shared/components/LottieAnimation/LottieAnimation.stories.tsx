import type { Meta, StoryObj } from '@storybook/react-native';

import { ANIMATIONS, type AnimationName } from '@assets/animations';

import { LottieAnimation } from './LottieAnimation';

const meta = {
  title: 'Media/LottieAnimation',
  component: LottieAnimation,
  args: { name: 'empty', size: 160, loop: false },
  argTypes: {
    name: { control: 'select', options: Object.keys(ANIMATIONS) as AnimationName[] },
    size: { control: { type: 'range', min: 24, max: 240, step: 8 } },
  },
} satisfies Meta<typeof LottieAnimation>;

export default meta;
type Story = StoryObj<typeof meta>;

/** Plays once and stays on its last picture. */
export const Playground: Story = {};

export const Search: Story = { args: { name: 'search' } };

export const Failure: Story = { args: { name: 'error' } };

export const Offline: Story = { args: { name: 'offline' } };

/** Loops without a seam. `color` paints the parts named `primary`. */
export const Looping: Story = { args: { name: 'loader', size: 96, loop: true, color: 'info' } };
