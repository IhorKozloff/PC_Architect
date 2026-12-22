import { z } from 'zod';

export const buildAnalysisRequestSchema = z.strictObject({
  componentIds: z
    .array(
      z.string()
        .trim()
        .min(1)
        .max(64),
    )
    .min(1)
    .max(8)
    .refine(
      (ids) => new Set(ids).size === ids.length,
      {
        message: 'Component IDs must be unique',
      },
    ),

  budget: z
    .number()
    .int()
    .min(0)
    .max(100_000)
    .optional(),
});

export type BuildAnalysisRequest = z.infer<
  typeof buildAnalysisRequestSchema
>;