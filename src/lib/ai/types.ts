export type AIProviderName =
  | "gemini"
  | "claude"
  | "openai";

export type AIErrorCode =
  | "CONFIGURATION_ERROR"
  | "AUTHENTICATION_ERROR"
  | "PERMISSION_DENIED"
  | "INVALID_REQUEST"
  | "MODEL_NOT_FOUND"
  | "RATE_LIMIT_EXCEEDED"
  | "PROVIDER_UNAVAILABLE"
  | "TIMEOUT"
  | "NETWORK_ERROR"
  | "OUTPUT_TRUNCATED"
  | "CONTENT_BLOCKED"
  | "EMPTY_RESPONSE"
  | "INVALID_RESPONSE"
  | "UNKNOWN_ERROR"
  | "REQUEST_ABORTED"
  | "GENERATION_FAILED";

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

export interface AIGenerationConfig {
  temperature?: number;
  maxOutputTokens?: number;
  topP?: number;
  topK?: number;
}

export interface AIRequest {
  prompt: string;
  systemInstruction?: string;
  generationConfig?: AIGenerationConfig;
}

export interface AIUsage {
  inputTokens?: number;
  outputTokens?: number;
  thinkingTokens?: number;
  totalTokens?: number;
}

export interface AIResponse {
  provider: AIProviderName;
  model: string;
  text: string;
  finishReason: string;
  usage: AIUsage;
  durationMs: number;
}

export interface AIStructuredResponse<T> extends AIResponse {
  data: T;
}