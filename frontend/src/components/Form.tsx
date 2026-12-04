import type { ComponentProps } from 'react';
import {
  FormProvider,
  type FieldValues,
  type SubmitHandler,
  type UseFormReturn,
} from 'react-hook-form';

type FormProps<
  TFieldValues extends FieldValues,
  TSubmitValues extends FieldValues = TFieldValues,
> = Omit<ComponentProps<'form'>, 'onSubmit'> & {
  methods: UseFormReturn<TFieldValues, unknown, TSubmitValues>;
  onSubmit: SubmitHandler<TSubmitValues>;
};

export function Form<
  TFieldValues extends FieldValues,
  TSubmitValues extends FieldValues = TFieldValues,
>({
  methods,
  onSubmit,
  className = '',
  children,
  ...props
}: FormProps<TFieldValues, TSubmitValues>) {
  return (
    <FormProvider {...methods}>
      <form
        noValidate
        className={`flex flex-col gap-4 ${className}`}
        onSubmit={methods.handleSubmit(onSubmit)}
        {...props}
      >
        {children}
      </form>
    </FormProvider>
  );
}
