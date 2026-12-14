import { AIProviderError } from '@/lib/ai/errors';
import { GeminiCandidate, GeminiGenerateContentResponse } from '@/lib/ai/types';

export function validateGeminiResponse(
  data: GeminiGenerateContentResponse
): GeminiCandidate {
  const blockReason =
    data.promptFeedback?.blockReason;

  if (
    blockReason &&
    blockReason !== 'BLOCK_REASON_UNSPECIFIED'
  ) {
    throw new AIProviderError({
      provider: 'gemini',
      code: 'CONTENT_BLOCKED',
      message: `Prompt blocked: ${blockReason}`,
      retryable: false,
      cause: data.promptFeedback,
    });
  }

  const candidate = data.candidates?.[0];

  if (!candidate) {
    throw new AIProviderError({
      provider: 'gemini',
      code: 'EMPTY_RESPONSE',
      message: 'Gemini returned no candidates',
      retryable: false,
    });
  }

  switch (candidate.finishReason) {
  case 'STOP':
    break;

  case 'MAX_TOKENS':
    throw new AIProviderError({
      provider: 'gemini',
      code: 'OUTPUT_TRUNCATED',
      message: 'Gemini output token limit reached',
      retryable: false,
    });

  case 'SAFETY':
  case 'RECITATION':
  case 'BLOCKLIST':
  case 'PROHIBITED_CONTENT':
  case 'SPII':
    throw new AIProviderError({
      provider: 'gemini',
      code: 'CONTENT_BLOCKED',
      message: `Generation blocked: ${candidate.finishReason}`,
      retryable: false,
    });

  case 'MALFORMED_FUNCTION_CALL':
    throw new AIProviderError({
      provider: 'gemini',
      code: 'INVALID_RESPONSE',
      message: 'Gemini returned a malformed function call',
      retryable: false,
    });

  default:
    throw new AIProviderError({
      provider: 'gemini',
      code: 'GENERATION_FAILED',
      message: `Unexpected finish reason: ${candidate.finishReason ?? 'missing'
      }`,
      retryable: false,
    });
  }

  return candidate;
};

export function extractGeminiText(
  candidate: GeminiCandidate
): string {
  const text =
    candidate.content?.parts
      ?.filter((part) => !part.thought)
      .map((part) => part.text ?? '')
      .join('') ?? '';

  if (!text.trim()) {
    throw new AIProviderError({
      provider: 'gemini',
      code: 'EMPTY_RESPONSE',
      message: 'Gemini returned no text',
      retryable: false,
    });
  }

  return text;
}