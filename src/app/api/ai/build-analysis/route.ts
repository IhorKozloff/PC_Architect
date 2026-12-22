import { NextResponse } from 'next/server';

import { auth } from '@/auth';

import {
  analyzeBuild,
  BuildAnalysisInputError,
} from '@/lib/ai/build-analyzer/analyzer';

import { AIProviderError } from '@/lib/ai/errors';

import { buildAnalysisRequestSchema } from
  '@/app/api/schemas/build-analysis-request';

export async function POST(request: Request) {
  // Temporarily allow AI analysis only in local development.
  if (
    process.env.NODE_ENV !== 'development' ||
    process.env.VERCEL_ENV
  ) {
    return NextResponse.json(
      { error: 'Not found' },
      { status: 404 },
    );
  }

  try {
    // 1. Authentication
    const session = await auth();

    if (!session?.user?.id) {
      return NextResponse.json(
        { error: 'Unauthorized' },
        { status: 401 },
      );
    }

    // 2. Content-Type validation
    const contentType = request.headers
      .get('content-type')
      ?.split(';')[0]
      .trim()
      .toLowerCase();

    if (contentType !== 'application/json') {
      return NextResponse.json(
        { error: 'Unsupported media type' },
        { status: 415 },
      );
    }

    // 3. JSON parsing
    let body: unknown;

    try {
      body = await request.json();
    } catch {
      return NextResponse.json(
        { error: 'Invalid JSON' },
        { status: 400 },
      );
    }

    // 4. Request validation
    const parsed = buildAnalysisRequestSchema.safeParse(body);

    if (!parsed.success) {
      return NextResponse.json(
        {
          error: 'Invalid request',
          issues: parsed.error.issues,
        },
        { status: 400 },
      );
    }

    // 5. AI analysis
    const result = await analyzeBuild(parsed.data);

    // 6. Successful response
    return NextResponse.json(
      {
        success: true,
        result,
      },
      {
        status: 200,
        headers: {
          'Cache-Control': 'no-store',
        },
      },
    );
  } catch (error) {
    // Invalid component selection
    if (error instanceof BuildAnalysisInputError) {
      return NextResponse.json(
        { error: error.message },
        { status: 422 },
      );
    }

    // AI provider errors
    if (error instanceof AIProviderError) {
      const status =
        error.code === 'RATE_LIMIT_EXCEEDED' ? 429 :
          error.code === 'TIMEOUT' ? 504 :
            error.code === 'PROVIDER_UNAVAILABLE' ? 503 :
              502;

      console.error('[AI Build Analyzer]', error.code);

      return NextResponse.json(
        {
          error: 'AI analysis failed',
          code: error.code,
        },
        { status },
      );
    }

    // Unexpected server errors
    console.error('[AI Build Analyzer] Unexpected error');

    return NextResponse.json(
      { error: 'Internal server error' },
      { status: 500 },
    );
  }
}