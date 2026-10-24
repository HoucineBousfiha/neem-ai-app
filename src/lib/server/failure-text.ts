// Server-only, no imports so it's unit-tested directly.
/**
 * What went wrong, without the request's data: a failed database query's own message holds its
 * parameters (a skin description, say), so it gives the database error under it instead.
 */
export function failureText(err: unknown): string {
  if (!(err instanceof Error)) return String(err);
  const cause = err.cause;
  if (err.message.startsWith("Failed query") && cause instanceof Error) {
    const code = (cause as { code?: unknown }).code;
    return `database error${typeof code === "string" ? ` ${code}` : ""}: ${cause.message}`;
  }
  return err.message;
}
