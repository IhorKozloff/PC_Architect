
import { AIProviderError } from '@/lib/ai/errors';
import type { GeminiErrorResponse } from './types';
import { AIErrorCode } from '@/lib/ai/types';

export function normalizeGeminiError(
  status: number,
  data: GeminiErrorResponse
): AIProviderError {
  const providerError = data?.error;

  const message =
    providerError?.message ??
    'Unknown Gemini API error';

  const isInvalidApiKey = providerError?.details?.some(
    (detail) => detail.reason === 'API_KEY_INVALID'
  );

  let code: AIErrorCode = 'UNKNOWN_ERROR';
  let retryable = false;

  if (isInvalidApiKey) {
    code = 'AUTHENTICATION_ERROR';
  } else {
    switch (status) {
    case 400:
      code = 'INVALID_REQUEST';
      break;

    case 401:
      code = 'AUTHENTICATION_ERROR';
      break;

    case 403:
      code = 'PERMISSION_DENIED';
      break;

    case 404:
      code = 'MODEL_NOT_FOUND';
      break;

    case 429:
      code = 'RATE_LIMIT_EXCEEDED';
      break;

    case 500:
    case 502:
    case 503:
      code = 'PROVIDER_UNAVAILABLE';
      retryable = true;
      break;

    case 504:
      code = 'TIMEOUT';
      retryable = true;
      break;
    }
  }

  return new AIProviderError({
    provider: 'gemini',
    code,
    message,
    status,
    retryable,
    cause: data,
  });
};

export function normalizeGeminiException(
  error: unknown
): AIProviderError {
  if (error instanceof AIProviderError) {
    return error;
  }

  if (error instanceof Error) {
    switch (error.name) {
    case 'TimeoutError':
      return new AIProviderError({
        provider: 'gemini',
        code: 'TIMEOUT',
        message: 'Gemini request timed out',
        retryable: true,
        cause: error,
      });

    case 'AbortError':
      return new AIProviderError({
        provider: 'gemini',
        code: 'REQUEST_ABORTED',
        message: 'Gemini request was aborted',
        retryable: false,
        cause: error,
      });

    case 'TypeError':
      return new AIProviderError({
        provider: 'gemini',
        code: 'NETWORK_ERROR',
        message: 'Failed to connect to Gemini API',
        retryable: true,
        cause: error,
      });

    case 'SyntaxError':
      return new AIProviderError({
        provider: 'gemini',
        code: 'INVALID_RESPONSE',
        message: 'Gemini returned invalid JSON',
        retryable: false,
        cause: error,
      });
    }
  }

  return new AIProviderError({
    provider: 'gemini',
    code: 'UNKNOWN_ERROR',
    message: 'Unexpected Gemini API error',
    retryable: false,
    cause: error,
  });
}