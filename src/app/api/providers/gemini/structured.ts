import { AIProviderError } from "@/lib/ai/errors";
import { z } from "zod";


export function parseGeminiStructuredOutput<
  T extends z.ZodType
>(
  text: string,
  schema: T
): z.infer<T> {
  let parsed: unknown;

  try {
    parsed = JSON.parse(text);
  } catch (error) {
    throw new AIProviderError({
      provider: "gemini",
      code: "INVALID_RESPONSE",
      message: "Gemini returned invalid JSON",
      retryable: false,
      cause: error,
    });
  }

  const result = schema.safeParse(parsed);

  if (!result.success) {
    throw new AIProviderError({
      provider: "gemini",
      code: "INVALID_RESPONSE",
      message: "Gemini response does not match the schema",
      retryable: false,
      cause: result.error,
    });
  }

  return result.data;
}