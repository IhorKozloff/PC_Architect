export type JitterStrategy =
  | "none"
  | "full"
  | "equal";

export interface RetryOptions {
  maxRetries: number;

  baseDelayMs: number;

  maxDelayMs: number;

  jitter?: JitterStrategy;

  shouldRetry: (error: unknown) => boolean;

  onRetry?: (
    error: unknown,
    retryNumber: number,
    delayMs: number
  ) => void;
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => {
    setTimeout(resolve, ms);
  });
}

function calculateDelay(
  retryNumber: number,
  options: RetryOptions
): number {
  const exponentialDelay =
    options.baseDelayMs *
    2 ** (retryNumber - 1);

  const cappedDelay = Math.min(
    exponentialDelay,
    options.maxDelayMs
  );

  switch (options.jitter ?? "equal") {
    case "full":
      return Math.round(
        Math.random() * cappedDelay
      );

    case "equal":
      return Math.round(
        cappedDelay / 2 +
        Math.random() * (cappedDelay / 2)
      );

    case "none":
      return cappedDelay;
  }
}

export async function withRetry<T>(
  operation: () => Promise<T>,
  options: RetryOptions
): Promise<T> {
  if (
    !Number.isInteger(options.maxRetries) ||
    options.maxRetries < 0
  ) {
    throw new RangeError(
      "maxRetries must be a non-negative integer"
    );
  }

  if (
    !Number.isFinite(options.baseDelayMs) ||
    !Number.isFinite(options.maxDelayMs) ||
    options.baseDelayMs < 0 ||
    options.maxDelayMs < options.baseDelayMs
  ) {
    throw new RangeError(
      "Invalid retry delay configuration"
    );
  }

  let retries = 0;

  while (true) {
    try {
      return await operation();
    } catch (error) {
      if (
        retries >= options.maxRetries ||
        !options.shouldRetry(error)
      ) {
        throw error;
      }

      retries++;

      const delayMs = calculateDelay(
        retries,
        options
      );

      options.onRetry?.(
        error,
        retries,
        delayMs
      );

      await sleep(delayMs);
    }
  }
}