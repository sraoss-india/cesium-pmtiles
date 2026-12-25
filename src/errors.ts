export function destroyedError(what: string): Error {
  return new Error(`The ${what} has been destroyed`);
}

export function errorMessage(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}
