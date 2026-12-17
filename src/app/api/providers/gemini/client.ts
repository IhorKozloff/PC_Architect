import "server-only";

import { z } from "zod";





import {
  normalizeGeminiError,
  normalizeGeminiException,
} from "./errors";


import {
  parseGeminiStructuredOutput,
} from "./structured";

import type {
  GeminiGenerationConfig,
  GeminiGenerateContentRequest,
  GeminiGenerateContentResponse,
  GeminiErrorResponse,
} from "./types";
import { AIRequest, AIResponse, AIStructuredResponse } from "@/lib/ai/types";
import { AIProviderError } from "@/lib/ai/errors";
import { withRetry } from "@/lib/ai/utils/retry";
import { extractGeminiText, validateGeminiResponse } from "./validaitions";


async function executeGeminiRequest(
  request: AIRequest,
  generationConfig?: GeminiGenerationConfig
): Promise<AIResponse> {
  const apiKey = process.env.GEMINI_API_KEY;
  const model = process.env.GEMINI_MODEL;

  if (!apiKey || !model) {
    throw new AIProviderError({
      provider: "gemini",
      code: "CONFIGURATION_ERROR",
      message: "Missing Gemini configuration",
      retryable: false,
    });
  }

  const startTime = performance.now();

  const url =
    `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`;

  const body: GeminiGenerateContentRequest = {
    contents: [
      {
        role: "user",
        parts: [
          {
            text: request.prompt,
          },
        ],
      },
    ],

    generationConfig: {
      ...request.generationConfig,
      ...generationConfig,
    },
  };

  if (request.systemInstruction) {
    body.systemInstruction = {
      parts: [
        {
          text: request.systemInstruction,
        },
      ],
    };
  }

  return withRetry(
    async () => {
      let response: Response;
      let data: unknown;

      try {
        response = await fetch(url, {
          method: "POST",

          headers: {
            "Content-Type": "application/json",
            "x-goog-api-key": apiKey,
          },

          body: JSON.stringify(body),

          signal: AbortSignal.timeout(15_000),

          cache: "no-store",
        });

        data = await response.json();
      } catch (error) {
        throw normalizeGeminiException(error);
      }

      if (!response.ok) {
        throw normalizeGeminiError(
          response.status,
          data as GeminiErrorResponse
        );
      }

      const generationData =
        data as GeminiGenerateContentResponse;

      const candidate =
        validateGeminiResponse(generationData);

      const text = extractGeminiText(candidate);

      return {
        provider: "gemini",

        model: generationData.modelVersion ?? model,

        text,

        finishReason: candidate.finishReason!,

        usage: {
          inputTokens:
            generationData.usageMetadata?.promptTokenCount,

          outputTokens:
            generationData.usageMetadata?.candidatesTokenCount,

          thinkingTokens:
            generationData.usageMetadata?.thoughtsTokenCount,

          totalTokens:
            generationData.usageMetadata?.totalTokenCount,
        },

        durationMs: Math.round(
          performance.now() - startTime
        ),
      };
    },

    {
      maxRetries: 2,

      baseDelayMs: 1000,

      maxDelayMs: 5000,

      jitter: "equal",

      shouldRetry: (error) =>
        error instanceof AIProviderError &&
        error.retryable,

      onRetry: (error, retryNumber, delayMs) => {
        console.warn("[Gemini] Retrying request", {
          retryNumber,
          delayMs,

          code:
            error instanceof AIProviderError
              ? error.code
              : "UNKNOWN_ERROR",
        });
      },
    }
  );
}


export async function generateGeminiContent(
  request: AIRequest
): Promise<AIResponse> {
  return executeGeminiRequest(request);
}


export async function generateGeminiStructuredContent<
  T extends z.ZodType
>(
  request: AIRequest,
  schema: T
): Promise<AIStructuredResponse<z.infer<T>>> {
  const startTime = performance.now();

  const responseJsonSchema = z.toJSONSchema(schema);

  const response = await executeGeminiRequest(
    request,
    {
      responseMimeType: "application/json",
      responseJsonSchema,
    }
  );

  const data = parseGeminiStructuredOutput(
    response.text,
    schema
  );

  return {
    ...response,

    data,

    durationMs: Math.round(
      performance.now() - startTime
    ),
  };
}