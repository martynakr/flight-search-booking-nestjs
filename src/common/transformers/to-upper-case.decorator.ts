import { Transform } from 'class-transformer';

// Uppercases a string before validation, so `mel` and `MEL` are the same.
// Values that are not strings are left as they are, so the validators can reject them
export const ToUpperCase = () =>
  Transform(({ value }: { value: unknown }) =>
    typeof value === 'string' ? value.toUpperCase() : value,
  );
