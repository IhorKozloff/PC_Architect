import { z } from 'zod';

export const scoreSchema = z
  .number()
  .int()
  .min(0)
  .max(100);

export const confidenceSchema = z.enum([
  'low',
  'medium',
  'high',
]);

export const componentCategorySchema = z.enum([
  'CPU',
  'GPU',
  'RAM',
  'MOTHERBOARD',
  'STORAGE',
  'PSU',
  'CASE',
  'COOLING',
  'OTHER',
]);

export const prioritySchema = z.enum([
  'low',
  'medium',
  'high',
]);

export const performanceSchema = z.object({
  gaming: scoreSchema.describe(
    'Qualitative gaming suitability score'
  ),

  productivity: scoreSchema.describe(
    'Qualitative productivity suitability score'
  ),

  upgradePotential: scoreSchema.describe(
    'Future hardware upgrade potential'
  ),
});

export const recommendationSchema = z.object({
  component: componentCategorySchema.describe(
    'Hardware component category'
  ),

  priority: prioritySchema.describe(
    'Importance of the recommendation'
  ),

  message: z
    .string()
    .min(1)
    .describe(
      'Clear and actionable recommendation'
    ),
});

export const buildAnalysisSchema = z.object({
  summary: z
    .string()
    .min(1)
    .describe(
      'Concise overall assessment of the PC build'
    ),

  overallScore: scoreSchema.describe(
    'Overall suitability for the intended workload. ' +
    'This is a qualitative assessment, not a benchmark result.'
  ),

  confidence: confidenceSchema.describe(
    'Self-reported confidence based on the ' +
    'completeness of the available information'
  ),

  performance: performanceSchema.describe(
    'Qualitative performance assessment'
  ),

  estimatedPowerConsumption: z
    .number()
    .min(0)
    .nullable()
    .describe(
      'Estimated system power consumption in watts ' +
      'under gaming load. Return null if information ' +
      'is insufficient.'
    ),

  strengths: z
    .array(z.string().min(1))
    .min(1)
    .max(5)
    .describe(
      'Main strengths of the PC build'
    ),

  recommendations: z
    .array(recommendationSchema)
    .min(1)
    .max(5)
    .describe(
      'Actionable hardware recommendations'
    ),

  missingInformation: z
    .array(z.string().min(1))
    .describe(
      'Information missing for a reliable assessment'
    ),
});

export type BuildAnalysis = z.infer<
  typeof buildAnalysisSchema
>;

export type BuildPerformance = z.infer<
  typeof performanceSchema
>;

export type BuildRecommendation = z.infer<
  typeof recommendationSchema
>;

export type ComponentCategory = z.infer<
  typeof componentCategorySchema
>;

export type RecommendationPriority = z.infer<
  typeof prioritySchema
>;

export type AnalysisConfidence = z.infer<
  typeof confidenceSchema
>;