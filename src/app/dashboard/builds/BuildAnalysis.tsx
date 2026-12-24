'use client';

import { useId, useState } from 'react';
import { LoaderCircle, Sparkles } from 'lucide-react';
import { Button } from '@/components/ui/button';

import { BuildAnalysisReport, type ReportData } from './BuildAnalysisReport';

function analysisError(status: number) {
  switch (status) {
  case 401: return 'Log in to analyze this build.';
  case 404: return 'This build is no longer available for analysis.';
  case 422: return 'Check the components in this build before analyzing it.';
  case 429: return 'Too many requests. Please try again later.';
  default: return 'Could not analyze this build. Please try again.';
  }
}

export function useBuildAnalysis(buildId: string) {
  const [loading, setLoading] = useState(false);
  const [result, setResult] = useState<ReportData>();
  const [error, setError] = useState<string>();

  async function analyze() {
    if (loading) return;
    setLoading(true);
    setError(undefined);
    setResult(undefined);
    try {
      const response = await fetch('/api/ai/build-analysis', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ buildId }),
      });
      if (!response.ok) {
        setError(analysisError(response.status));
        return;
      }
      const data: { success: boolean; result?: ReportData } = await response.json();
      if (!data.success || !data.result?.analysis?.performance || !Array.isArray(data.result.validation?.missingCategories)) {
        setError(analysisError(500));
        return;
      }
      setResult(data.result);
    } catch {
      setError(analysisError(500));
    } finally {
      setLoading(false);
    }
  }

  return { loading, result, error, analyze };
}

type Analysis = ReturnType<typeof useBuildAnalysis>;

export function AnalyzeButton({ analysis, guest }: { analysis: Analysis; guest: boolean }) {
  const { loading, result, analyze } = analysis;
  const hintId = useId();
  const button = (
    <Button type="button" variant="outline" disabled={guest || loading}
      onClick={guest ? undefined : analyze} aria-busy={loading}
      className="h-11 w-full px-2 min-[420px]:px-2.5 border-accent/30 bg-accent/5 hover:border-accent/60 hover:bg-accent/10 motion-reduce:transition-none sm:w-auto">
      {loading ? <LoaderCircle aria-hidden className="text-accent motion-safe:animate-spin" /> : <Sparkles aria-hidden className="text-accent" />}
      {loading ? 'Analyzing...' : result ? 'Analyze Again' : 'Analyze Build'}
    </Button>
  );
  if (!guest) return button;

  return (
    <span tabIndex={0} role="group" aria-label="Analyze Build" aria-disabled="true"
      aria-describedby={hintId}
      className="group relative cursor-not-allowed rounded-lg focus-visible:outline-2 focus-visible:outline-ring">
      {button}
      <span id={hintId} role="tooltip" className="absolute bottom-full right-0 z-10 hidden w-48 rounded-lg border border-border bg-popover px-3 py-2 text-sm text-popover-foreground shadow-lg group-hover:block group-focus-within:block">
        Log in to analyze this build.
      </span>
    </span>
  );
}

export function AnalysisResult({ analysis }: { analysis: Analysis }) {
  const { error, result, loading } = analysis;
  if (error) return <p role="alert" className="px-4 pb-4 text-sm text-red-300 sm:px-6">{error}</p>;
  if (loading || !result) return null;
  return <BuildAnalysisReport result={result} />;
}
