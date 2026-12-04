import { useForm, useWatch } from 'react-hook-form';
import { expect } from 'storybook/test';
import preview from '../../.storybook/preview';
import { Input } from './Input';

type ExampleProps = {
  label?: string;
  error?: string;
  disabled?: boolean;
  id?: string;
};

function InputExample(props: ExampleProps) {
  const { register, control } = useForm<{ email: string }>({
    defaultValues: { email: '' },
  });
  const email = useWatch({ control, name: 'email' });

  return (
    <div className="flex max-w-sm flex-col gap-2">
      <Input
        name="email"
        register={register}
        type="email"
        placeholder="jane@example.com"
        {...props}
      />
      <output aria-label="Form value">{email}</output>
    </div>
  );
}

const meta = preview.meta({
  title: 'Components/Input',
  component: InputExample,
  args: { label: 'Email' },
});

export const Default = meta.story({});

export const WithoutLabel = meta.story({
  args: { label: undefined },
});

export const WithError = meta.story({
  args: { error: 'Enter a valid email' },
});

export const Disabled = meta.story({
  args: { disabled: true },
});

export const LabelIsLinkedToInput = meta.story({
  play: async ({ canvas }) => {
    const input = canvas.getByLabelText('Email');

    await expect(input).toHaveAttribute('id', 'email');
    await expect(input).toHaveAttribute('name', 'email');
  },
});

export const TypingUpdatesFormValue = meta.story({
  play: async ({ canvas, userEvent }) => {
    await userEvent.type(canvas.getByLabelText('Email'), 'jane@example.com');

    await expect(canvas.getByLabelText('Form value')).toHaveTextContent(
      'jane@example.com',
    );
  },
});
