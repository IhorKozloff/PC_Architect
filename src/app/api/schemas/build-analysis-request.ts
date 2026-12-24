import { z } from 'zod';

export const buildAnalysisRequestSchema = z.strictObject({
  buildId: z.string().regex(/^[a-zA-Z0-9_-]{1,64}$/),
});

export type BuildAnalysisRequest = z.infer<typeof buildAnalysisRequestSchema>;
