import { NextResponse } from "next/server";

import { AIProviderError } from "@/lib/ai/errors";
import { withRetry } from "@/lib/ai/utils/retry";
import { normalizeGeminiError, normalizeGeminiException } from "../providers/gemini/errors";
import { GeminiErrorResponse, GeminiGenerateContentResponse } from "../providers/gemini/types";
import { extractGeminiText, validateGeminiResponse } from "../providers/gemini/validaitions";


export async function GET() {
  const apiKey = process.env.GEMINI_API_KEY;
  const model = process.env.GEMINI_MODEL;

  if (!apiKey || !model) {
    return NextResponse.json(
      { error: "Missing Gemini configuration" },
      { status: 500 }
    );
  }

  const url =
    `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`;

  const prompt = `
    Describe the AMD Ryzen 5 5600 processor.

    Include its name, category, description,
    advantages and disadvantages.

    Respond in Ukrainian, except for the
    product name and category identifier.

    Keep the description concise.

    Do not invent hardware specifications.
  `;

  const responseSchema = {
    type: "OBJECT",

    properties: {
      name: {
        type: "STRING",
      },

      category: {
        type: "STRING",

        enum: [
          "CPU",
          "GPU",
          "RAM",
          "MOTHERBOARD",
          "STORAGE",
          "PSU",
          "OTHER",
        ],
      },

      description: {
        type: "STRING",
      },

      advantages: {
        type: "ARRAY",

        items: {
          type: "STRING",
        },
      },

      disadvantages: {
        type: "ARRAY",

        items: {
          type: "STRING",
        },
      },
    },

    required: [
      "name",
      "category",
      "description",
      "advantages",
      "disadvantages",
    ],
  };

  const generationConfig = {
    temperature: 1,
    maxOutputTokens: 1024,
    responseMimeType: "application/json",
    responseSchema,
  };

  const startTime = performance.now();

  let attempts = 0;

  const retryLogs: {
    retryNumber: number;
    delayMs: number;
    elapsedMs: number;
    code: string;
  }[] = [];

  try {
    const data = await withRetry(
      async () => {
        attempts++;

        console.log(
          `[Structured Output] Attempt #${attempts}`
        );

        let response: Response;
        let data: unknown;

        try {
          response = await fetch(url, {
            method: "POST",

            headers: {
              "Content-Type": "application/json",
              "x-goog-api-key": apiKey,
            },

            body: JSON.stringify({
              contents: [
                {
                  role: "user",

                  parts: [
                    {
                      text: prompt,
                    },
                  ],
                },
              ],

              generationConfig,
            }),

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

        return data as GeminiGenerateContentResponse;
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
          const code =
            error instanceof AIProviderError
              ? error.code
              : "UNKNOWN_ERROR";

          retryLogs.push({
            retryNumber,
            delayMs,

            elapsedMs: Math.round(
              performance.now() - startTime
            ),

            code,
          });

          console.warn("[Structured Output] Retry", {
            retryNumber,
            delayMs,
            code,
          });
        },
      }
    );

    const candidate = validateGeminiResponse(data);

    const text = extractGeminiText(candidate);

    let parsed: unknown = null;
    let isValidJson = false;

    try {
      parsed = JSON.parse(text);
      isValidJson = true;
    } catch {
      isValidJson = false;
    }

    return NextResponse.json({
      test: "Structured Output",

      success: isValidJson,

      attempts,

      retryLogs,

      rawText: text,

      isValidJson,

      parsed,

      model: data.modelVersion,

      finishReason: candidate.finishReason,

      durationMs: Math.round(
        performance.now() - startTime
      ),

      usage: {
        inputTokens:
          data.usageMetadata?.promptTokenCount,

        outputTokens:
          data.usageMetadata?.candidatesTokenCount,

        thinkingTokens:
          data.usageMetadata?.thoughtsTokenCount,

        totalTokens:
          data.usageMetadata?.totalTokenCount,
      },
    });
  } catch (error) {
    return NextResponse.json({
      test: "Structured Output",

      success: false,

      attempts,

      retryLogs,

      durationMs: Math.round(
        performance.now() - startTime
      ),

      error:
        error instanceof AIProviderError
          ? {
              provider: error.provider,
              code: error.code,
              message: error.message,
              status: error.status,
              retryable: error.retryable,
            }
          : {
              code: "UNKNOWN_ERROR",

              message:
                error instanceof Error
                  ? error.message
                  : "Unknown error",
            },
    });
  }
}