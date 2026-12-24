import type { BuildValidationRequest } from
  '@/lib/build-validation';

import { generateGeminiStructuredContent } from
  '@/app/api/providers/gemini/client';

import { buildAnalysisSchema } from
  '@/app/api/schemas/build-analysis';

import { createBuildAnalysisContextFromCatalog } from
  './context-builder.server';

import {
  BUILD_ANALYSIS_SYSTEM_INSTRUCTION,
  createBuildAnalysisPrompt,
} from './prompts';

export async function analyzeBuild(
  request: BuildValidationRequest,
) {
  const context =
    await createBuildAnalysisContextFromCatalog(request);

  if (
    context.components.length === 0 ||
    !context.isPriceComplete
  ) {
    throw new BuildAnalysisInputError(
      'One or more components were not found in the catalog',
    );
  }

  const response = await generateGeminiStructuredContent(
    {
      systemInstruction:
        BUILD_ANALYSIS_SYSTEM_INSTRUCTION,

      prompt:
        createBuildAnalysisPrompt(context),

      generationConfig: {
        temperature: 0.3,
        maxOutputTokens: 2048,
      },
    },
    buildAnalysisSchema,
  );

  return {
    analysis: {
      ...response.data,
      estimatedPowerConsumption: null,
    },

    validation: context.validation,

    currency: context.currency,

    isPriceComplete: context.isPriceComplete,

    missingComponentIds: context.missingComponentIds,

    model: response.model,

    usage: response.usage,

    durationMs: response.durationMs,
  };
}

export class BuildAnalysisInputError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'BuildAnalysisInputError';
  }
}