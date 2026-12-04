import { zodResolver } from '@hookform/resolvers/zod';
import { useForm, useFormContext } from 'react-hook-form';
import { expect, fn } from 'storybook/test';
import { z } from 'zod';
import preview from '../../.storybook/preview';
import { Button } from './Button';
import { Form } from './Form';
import { Input } from './Input';

const searchSchema = z.object({
  email: z.email('Enter a valid email'),
  passengers: z.coerce
    .number<string>()
    .int()
    .min(1, 'At least 1 passenger'),
});

function SubmitButton() {
  const {
    formState: { isSubmitting },
  } = useFormContext();

  return (
    <Button type="submit" disabled={isSubmitting}>
      {isSubmitting ? 'Booking…' : 'Continue'}
    </Button>
  );
}

type ExampleProps = {
  onSubmit: (data: z.output<typeof searchSchema>) => unknown;
};

function FormExample({ onSubmit }: ExampleProps) {
  const methods = useForm({
    resolver: zodResolver(searchSchema),
    defaultValues: { email: '', passengers: '1' },
  });
  const { errors } = methods.formState;

  return (
    <Form
      methods={methods}
      onSubmit={onSubmit}
      aria-label="Passenger details"
      className="max-w-sm"
    >
      <Input
        name="email"
        register={methods.register}
        label="Email"
        type="email"
        error={errors.email?.message}
      />
      <Input
        name="passengers"
        register={methods.register}
        label="Passengers"
        type="number"
        error={errors.passengers?.message}
      />
      <SubmitButton />
    </Form>
  );
}

const meta = preview.meta({
  title: 'Components/Form',
  component: FormExample,
  args: { onSubmit: fn() },
});

export const Default = meta.story({});

export const ShowsErrorsAndDoesNotSubmit = meta.story({
  play: async ({ args, canvas, userEvent }) => {
    await userEvent.type(canvas.getByLabelText('Email'), 'not-an-email');
    await userEvent.clear(canvas.getByLabelText('Passengers'));
    await userEvent.type(canvas.getByLabelText('Passengers'), '0');
    await userEvent.click(canvas.getByRole('button', { name: 'Continue' }));

    await expect(
      await canvas.findByText('Enter a valid email'),
    ).toBeInTheDocument();
    await expect(canvas.getByText('At least 1 passenger')).toBeInTheDocument();
    await expect(args.onSubmit).not.toHaveBeenCalled();
  },
});

export const SubmitsConvertedValues = meta.story({
  play: async ({ args, canvas, userEvent }) => {
    await userEvent.type(canvas.getByLabelText('Email'), 'jane@example.com');
    await userEvent.clear(canvas.getByLabelText('Passengers'));
    await userEvent.type(canvas.getByLabelText('Passengers'), '2');
    await userEvent.click(canvas.getByRole('button', { name: 'Continue' }));

    await expect(args.onSubmit).toHaveBeenCalledWith(
      { email: 'jane@example.com', passengers: 2 },
      expect.anything(),
    );
  },
});

export const DisablesBrowserValidation = meta.story({
  play: async ({ canvas }) => {
    await expect(
      canvas.getByRole('form', { name: 'Passenger details' }),
    ).toHaveAttribute('novalidate');
  },
});

export const ChildrenCanReadFormState = meta.story({
  args: {
    onSubmit: fn(() => new Promise((resolve) => setTimeout(resolve, 300))),
  },
  play: async ({ canvas, userEvent }) => {
    await userEvent.type(canvas.getByLabelText('Email'), 'jane@example.com');
    await userEvent.click(canvas.getByRole('button', { name: 'Continue' }));

    const button = await canvas.findByRole('button', { name: 'Booking…' });
    await expect(button).toBeDisabled();
    await expect(
      await canvas.findByRole('button', { name: 'Continue' }),
    ).toBeEnabled();
  },
});
