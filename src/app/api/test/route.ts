import { NextResponse } from 'next/server';

import { z } from 'zod';

import { AIProviderError } from '@/lib/ai/errors';
import { generateGeminiContent, generateGeminiStructuredContent } from '../providers/gemini/client';

const componentSchema = z.object({
  name: z.string(),

  category: z.enum([
    'CPU',
    'GPU',
    'RAM',
    'OTHER',
  ]),

  description: z.string(),

  advantages: z.array(z.string()).min(1).max(3),

  disadvantages: z.array(z.string()).min(1).max(3),
});

const comparisonSchema = z.object({
  firstComponent: z.string(),

  secondComponent: z.string(),

  differences: z.array(z.string()).min(1).max(5),

  conclusion: z.string(),
});

export async function GET(request: Request) {
  const host = request.headers.get('host') ?? new URL(request.url).host;
  if (process.env.NODE_ENV !== 'development' || process.env.VERCEL || process.env.VERCEL_ENV ||
      !/^(localhost|127\.0\.0\.1|\[::1\])(:\d+)?$/i.test(host) ||
      request.headers.get('sec-fetch-site') === 'cross-site') {
    return new NextResponse(null, { status: 404 });
  }

  try {
    const textResponse = await generateGeminiContent({
      prompt: 'Explain what a CPU is in two sentences.',

      systemInstruction: 'Respond in Ukrainian.',

      generationConfig: {
        temperature: 1,
        maxOutputTokens: 512,
      },
    });

    const componentResponse =
      await generateGeminiStructuredContent(
        {
          prompt: 'Describe AMD Ryzen 5 5600.',

          systemInstruction:
            'Respond in Ukrainian except for names and enum values. Do not invent specifications.',

          generationConfig: {
            temperature: 1,
            maxOutputTokens: 1024,
          },
        },
        componentSchema
      );

    const comparisonResponse =
      await generateGeminiStructuredContent(
        {
          prompt: 'Compare DDR4 and DDR5 RAM.',

          systemInstruction:
            'Respond in Ukrainian. Do not invent specifications.',

          generationConfig: {
            temperature: 1,
            maxOutputTokens: 1024,
          },
        },
        comparisonSchema
      );

    return NextResponse.json({
      success: true,

      textResponse,

      componentResponse,

      comparisonResponse,
    });
  } catch (error) {
    return NextResponse.json(
      {
        success: false,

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
              code: 'UNKNOWN_ERROR',
              message:
                  error instanceof Error
                    ? error.message
                    : 'Unknown error',
            },
      },
      {
        status: 502,
      }
    );
  }
}
