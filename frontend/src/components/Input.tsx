import type { ComponentProps } from 'react';
import type { FieldValues, Path, UseFormRegister } from 'react-hook-form';

type InputProps<T extends FieldValues> = Omit<
  ComponentProps<'input'>,
  'name'
> & {
  name: Path<T>;
  register: UseFormRegister<T>;
  label?: string;
  error?: string;
  labelClassName?: string;
};

const baseClasses =
  'h-11 w-full rounded-lg border bg-white px-3 text-brand-950 outline-none transition-colors placeholder:text-brand-900/40 focus:ring-2 disabled:cursor-not-allowed disabled:bg-brand-50 disabled:text-brand-900/50';

const validClasses =
  'border-brand-200 focus:border-brand-600 focus:ring-brand-600/20';

const errorClasses = 'border-red-500 focus:border-red-500 focus:ring-red-500/20';

export function Input<T extends FieldValues>({
  name,
  register,
  label,
  error,
  id = name,
  className = '',
  labelClassName = '',
  ...props
}: InputProps<T>) {
  const errorId = `${id}-error`;

  return (
    <div className="flex flex-col gap-1.5">
      {label && (
        <label
          htmlFor={id}
          className={`text-sm font-medium text-brand-900 ${labelClassName}`}
        >
          {label}
        </label>
      )}
      <input
        id={id}
        aria-invalid={error ? true : undefined}
        aria-describedby={error ? errorId : undefined}
        className={`${baseClasses} ${error ? errorClasses : validClasses} ${className}`}
        {...props}
        {...register(name)}
      />
      {error && (
        <p id={errorId} className="text-sm text-red-600">
          {error}
        </p>
      )}
    </div>
  );
}
