import type {
  AIErrorCode,
  AIProviderName,
} from "./types";

interface AIProviderErrorOptions {
  provider: AIProviderName;
  code: AIErrorCode;
  message: string;
  status?: number;
  retryable?: boolean;
  cause?: unknown;
}

export class AIProviderError extends Error {
  readonly provider: AIProviderName;
  readonly code: AIErrorCode;
  readonly status?: number;
  readonly retryable: boolean;

  constructor(options: AIProviderErrorOptions) {
    super(options.message, {
      cause: options.cause,
    });

    this.name = "AIProviderError";

    this.provider = options.provider;
    this.code = options.code;
    this.status = options.status;
    this.retryable = options.retryable ?? false;
  }
}