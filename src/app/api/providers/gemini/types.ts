import { AIGenerationConfig } from "@/lib/ai/types";

export interface GeminiRequestPart {
  text: string;
}

export interface GeminiRequestContent {
  role: "user" | "model";
  parts: GeminiRequestPart[];
}

export interface GeminiPart {
  text?: string;
  thought?: boolean;
  thoughtSignature?: string;
}

export interface GeminiContent {
  role?: string;
  parts?: GeminiPart[];
}

export interface GeminiCandidate {
  content?: GeminiContent;
  finishReason?: string;
  index?: number;
}

export interface GeminiPromptFeedback {
  blockReason?: string;
  blockReasonMessage?: string;
}

export interface GeminiUsageMetadata {
  promptTokenCount?: number;
  candidatesTokenCount?: number;
  thoughtsTokenCount?: number;
  totalTokenCount?: number;
}

export interface GeminiGenerateContentResponse {
  candidates?: GeminiCandidate[];
  promptFeedback?: GeminiPromptFeedback;
  usageMetadata?: GeminiUsageMetadata;
  modelVersion?: string;
  responseId?: string;
}

export interface GeminiGenerationConfig extends AIGenerationConfig {
  responseMimeType?: "text/plain" | "application/json";

  responseJsonSchema?: Record<string, unknown>;
}

export interface GeminiGenerateContentRequest {
  contents: GeminiRequestContent[];

  systemInstruction?: {
    parts: GeminiRequestPart[];
  };

  generationConfig?: GeminiGenerationConfig;
}

export interface GeminiErrorDetail {
  "@type"?: string;
  reason?: string;
  domain?: string;
  message?: string;
  locale?: string;
  metadata?: Record<string, string>;
}

export interface GeminiErrorResponse {
  error: {
    code: number;
    message: string;
    status: string;
    details?: GeminiErrorDetail[];
  };
}

