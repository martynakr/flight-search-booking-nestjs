import type { ComponentType } from 'react';
import { expect, fn } from 'storybook/test';
import preview from '../../.storybook/preview';
import { Button } from './Button';

const meta = preview.meta({
  title: 'Components/Button',
  component: Button,
  args: {
    children: 'Search flights',
    onClick: fn(),
  },
  argTypes: {
    variant: {
      control: 'inline-radio',
      options: ['primary', 'secondary', 'tertiary'],
    },
  },
});

export const Primary = meta.story({
  args: { variant: 'primary' },
});

export const Secondary = meta.story({
  args: { variant: 'secondary', children: 'Change dates' },
});

export const Tertiary = meta.story({
  args: { variant: 'tertiary', children: 'Back to results' },
});

export const Disabled = meta.story({
  args: { disabled: true },
});

export const CallsOnClick = meta.story({
  play: async ({ args, canvas, userEvent }) => {
    await userEvent.click(
      canvas.getByRole('button', { name: 'Search flights' }),
    );

    await expect(args.onClick).toHaveBeenCalledOnce();
  },
});

export const DoesNotCallOnClickWhenDisabled = meta.story({
  args: { disabled: true },
  play: async ({ args, canvas, userEvent }) => {
    const button = canvas.getByRole('button', { name: 'Search flights' });

    await expect(button).toBeDisabled();
    await userEvent.click(button);
    await expect(args.onClick).not.toHaveBeenCalled();
  },
});
