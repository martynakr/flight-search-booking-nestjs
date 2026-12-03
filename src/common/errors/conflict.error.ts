export class ConflictError extends Error {
  constructor(
    message: string,

    public readonly code = 'CONFLICT',

    public readonly details: Record<string, unknown> = {},
  ) {
    super(message);
    this.name = 'ConflictError';
  }
}
