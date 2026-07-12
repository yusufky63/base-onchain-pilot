export const B20_INITIALIZATION_PENDING_MESSAGE =
  "This address is not an initialized B20 token.";

export type B20InitializationRetryOptions = {
  attempts?: number;
  baseDelayMs?: number;
};

export function isB20InitializationPendingError(error: unknown) {
  return (
    error instanceof Error &&
    error.message.includes(B20_INITIALIZATION_PENDING_MESSAGE)
  );
}

function boundedInteger(
  value: number | undefined,
  fallback: number,
  minimum: number,
  maximum: number,
) {
  const normalized =
    typeof value === "number" && Number.isFinite(value)
      ? Math.trunc(value)
      : fallback;
  return Math.min(Math.max(normalized, minimum), maximum);
}

export async function withB20InitializationRetry<T>(
  operation: () => Promise<T>,
  options: B20InitializationRetryOptions = {},
) {
  const attempts = boundedInteger(options.attempts, 1, 1, 8);
  const baseDelayMs = boundedInteger(options.baseDelayMs, 700, 0, 5_000);

  for (let attempt = 0; attempt < attempts; attempt += 1) {
    try {
      return await operation();
    } catch (error) {
      const isLastAttempt = attempt === attempts - 1;
      if (isLastAttempt || !isB20InitializationPendingError(error)) {
        throw error;
      }
      await new Promise((resolve) =>
        globalThis.setTimeout(resolve, baseDelayMs * (attempt + 1)),
      );
    }
  }

  throw new Error("B20 inspection retry exhausted unexpectedly.");
}
