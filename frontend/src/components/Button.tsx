import type { ComponentProps } from 'react'

type ButtonVariant = 'primary' | 'secondary' | 'tertiary'

type ButtonProps = ComponentProps<'button'> & {
  variant?: ButtonVariant
}

const baseClasses =
  'inline-flex items-center justify-center gap-2 font-semibold transition-colors cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-600 disabled:cursor-not-allowed disabled:opacity-50'

const variantClasses: Record<ButtonVariant, string> = {
  primary:
    'rounded-lg px-5 py-2.5 bg-accent-400 text-brand-950 hover:bg-accent-300 active:bg-accent-500',
  secondary:
    'rounded-lg px-5 py-2.5 border-2 border-brand-600 text-brand-700 hover:bg-brand-50 active:bg-brand-100',
  tertiary:
    'px-1 py-1 text-sm uppercase tracking-wider text-brand-700 hover:text-brand-900 hover:underline underline-offset-4',
}

export function Button({
  variant = 'primary',
  type = 'button',
  className = '',
  ...props
}: ButtonProps) {
  return (
    <button
      type={type}
      className={`${baseClasses} ${variantClasses[variant]} ${className}`}
      {...props}
    />
  )
}
