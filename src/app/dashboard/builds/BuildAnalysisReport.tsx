import { useId, useState } from 'react';
import {
  Briefcase, Check, ChevronDown, CircleCheck, Gamepad2, Info, Lightbulb,
  Puzzle, Sparkles, TrendingUp, TriangleAlert,
} from 'lucide-react';
import type { BuildAnalysis, BuildPerformance, BuildRecommendation } from '@/app/api/schemas/build-analysis';
import type { BuildValidationResult } from '@/lib/build-validation';
import { componentCategories } from '@/lib/constants';
import { cn } from '@/lib/utils';
import { iconMap } from '../components/category-icons';

export type ReportData = {
  analysis: BuildAnalysis;
  validation: Pick<BuildValidationResult, 'missingCategories' | 'checks'>;
  model?: string;
  durationMs?: number;
  usage?: { totalTokens?: number };
};

const levels = { high: 'High', medium: 'Medium', low: 'Low' };
const priority = { high: 0, medium: 1, low: 2 };
const colors = {
  high: 'bg-red-400/10 text-red-300',
  medium: 'bg-amber-400/10 text-amber-300',
  low: 'bg-accent/10 text-accent',
};
const badge = 'rounded-full px-2.5 py-1 text-xs font-medium';
const heading = 'flex items-center gap-2 font-semibold';

const confidenceColors = {
  high: 'bg-emerald-400/15 text-emerald-300',
  medium: 'bg-amber-400/15 text-amber-300',
  low: 'bg-red-400/15 text-red-300',
};

function ConfidenceBadge({ level }: { level: BuildAnalysis['confidence'] }) {
  const hint = useId();
  return (
    <span className="group relative w-fit max-w-full sm:mr-7">
      <span tabIndex={0} role="group" aria-label={levels[level] + ' confidence'} aria-describedby={hint}
        className={cn('flex cursor-help items-center gap-1.5 rounded-full px-3 py-1.5 text-[13px] font-semibold focus-visible:outline-2 focus-visible:outline-ring', confidenceColors[level])}>
        <Info aria-hidden className="size-4 shrink-0" />{levels[level]} confidence
      </span>
      <span role="tooltip" id={hint}
        className="absolute top-full left-0 z-10 hidden w-48 rounded-lg border border-border bg-popover p-3 text-xs text-popover-foreground shadow-lg group-focus-within:block group-hover:block sm:right-0 sm:left-auto sm:w-60">
        AI-reported confidence in the assessment, not verified compatibility.
      </span>
    </span>
  );
}

function Score({ score }: { score: number }) {
  const color = score < 50 ? 'text-red-400' : score < 75 ? 'text-amber-400' : 'text-emerald-400';
  return (
    <div className="relative grid size-28 shrink-0 place-content-center text-center">
      <svg aria-hidden viewBox="0 0 100 100" className="absolute inset-0 -rotate-90" fill="none" strokeWidth="7">
        <circle cx="50" cy="50" r="45" className="stroke-background" />
        <circle cx="50" cy="50" r="45" pathLength="100" stroke="currentColor"
          strokeDasharray="100" strokeLinecap={score ? 'round' : 'butt'}
          strokeDashoffset={100 - score}
          className={cn(color, 'motion-safe:transition-[stroke-dashoffset] motion-safe:duration-700 motion-safe:starting:[stroke-dashoffset:100]')} />
      </svg>
      <span className="sr-only">Overall score</span>
      <strong className="text-[34px] leading-tight">{score}</strong>
      <span className="text-xs text-muted-foreground">/ 100</span>
    </div>
  );
}

const metrics = [
  ['gaming', 'Gaming', Gamepad2],
  ['productivity', 'Productivity', Briefcase],
  ['upgradePotential', 'Upgrade Potential', TrendingUp],
] as const;

function Performance({ scores, note }: { scores: BuildPerformance; note?: string }) {
  return (
    <section>
      <h4 className="font-semibold">Estimated Performance Potential</h4>
      {note && (
        <p className="mt-2 flex items-start gap-2 font-medium text-accent">
          <Info aria-hidden className="mt-0.5 size-4 shrink-0" />{note}
        </p>
      )}
      <p className="mt-1 text-xs text-muted-foreground">Qualitative estimates, not benchmark results.</p>
      {metrics.map(([key, label, Icon]) => (
        <div key={key} className="mt-4">
          <div className="mb-1.5 flex items-center gap-2">
            <Icon aria-hidden className="size-4 shrink-0 text-accent" />
            {label}
            <span className="ml-auto shrink-0 font-mono text-xs text-accent">{scores[key]}/100</span>
          </div>
          <div className="h-1.5 overflow-hidden rounded-full bg-background">
            <div style={{ width: scores[key] + '%' }}
              className="h-full origin-left rounded-full bg-accent motion-safe:transition-transform motion-safe:duration-700 motion-safe:starting:scale-x-0" />
          </div>
        </div>
      ))}
    </section>
  );
}

function Recommendations({ items }: { items: BuildRecommendation[] }) {
  const sorted = [...items].sort((a, b) => priority[a.priority] - priority[b.priority]);
  return (
    <section>
      <h4 className={heading}><Lightbulb aria-hidden className="size-4 text-accent" />Recommendations</h4>
      <ul className="mt-3 space-y-2">
        {sorted.map(({ component, priority, message }, index) => {
          const category = componentCategories.find(c => c.id === component.toLowerCase());
          const Icon = category ? iconMap[category.icon] : Puzzle;
          return (
            <li key={index} className="rounded-lg border border-border bg-white/[0.035] p-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="flex items-center gap-2 font-medium">
                  <Icon aria-hidden className="size-4 shrink-0 text-accent" />{category?.name ?? 'Other'}
                </span>
                <span className={cn(badge, colors[priority])}>{levels[priority]}</span>
              </div>
              <p lang="uk" className="mt-2 whitespace-pre-line text-slate-200">{message}</p>
            </li>
          );
        })}
      </ul>
    </section>
  );
}

const aliases = {
  cpu: 'процесор', gpu: 'відеокарта', motherboard: 'материнська плата',
  ram: 'оперативна пам’ять', storage: 'накопичувач', psu: 'блок живлення',
  case: 'корпус', cooling: 'система охолодження',
};

function normalize(text: string) {
  return text.toLowerCase().replace(/[’']/g, '').replace(/[.!:]$/, '').trim();
}

function Missing({ analysis, validation }: ReportData) {
  const missing = validation.missingCategories.map(id => ({
    id, name: componentCategories.find(c => c.id === id)?.name ?? id.toUpperCase(),
  }));
  const names = new Set(missing.flatMap(c => [c.id, c.name, aliases[c.id]]).map(normalize));
  const info = analysis.missingInformation.filter(item =>
    !item.split(/[,;|]/).every(part => names.has(normalize(part))));
  return (
    <>
      {missing.length > 0 && (
        <section>
          <h4 className={heading}><TriangleAlert aria-hidden className="size-4 text-amber-300" />Missing Components</h4>
          <ul className="mt-3 flex flex-wrap gap-2">
            {missing.map(c => <li key={c.id} className={cn(badge, colors.medium)}>{c.name}</li>)}
          </ul>
        </section>
      )}
      {info.length > 0 && (
        <section>
          <h4 className="font-semibold">Missing Information</h4>
          <ul lang="uk" className="mt-2 list-disc space-y-1 pl-5 text-slate-200 marker:text-orange-300">
            {info.map((item, i) => <li key={i}>{item}</li>)}
          </ul>
        </section>
      )}
    </>
  );
}

function Metadata({ model, durationMs, usage }: ReportData) {
  const tokens = usage?.totalTokens;
  const fields = [
    { label: 'AI Model', value: typeof model === 'string' && model.trim() },
    { label: 'Analysis Time', value: typeof durationMs === 'number' && Number.isFinite(durationMs) && durationMs >= 0 && (durationMs / 1000).toFixed(2) + ' s' },
    { label: 'Tokens Used', value: typeof tokens === 'number' && Number.isSafeInteger(tokens) && tokens >= 0 && tokens.toLocaleString('en-US') },
  ].filter(field => field.value);
  return fields.length ? (
    <footer className="border-t border-border pt-4">
      <dl aria-label="Technical Information" className="grid grid-cols-2 gap-3 sm:grid-cols-none sm:auto-cols-fr sm:grid-flow-col">
        {fields.map(({ label, value }) => (
          <div key={label} className="min-w-0 first:col-span-full sm:first:col-span-1">
            <dt className="text-xs text-muted-foreground">{label}</dt>
            <dd className="mt-1 font-medium tabular-nums">{value}</dd>
          </div>
        ))}
      </dl>
    </footer>
  ) : null;
}

export function BuildAnalysisReport({ result }: { result: ReportData }) {
  const [open, setOpen] = useState(true);
  const panel = useId();
  const { analysis, validation } = result;
  const total = componentCategories.length;
  const count = total - validation.missingCategories.length;
  const failures = validation.checks?.filter(check => check.status === 'failed') ?? [];
  const critical = failures.length > 0;
  const note = critical ? 'Potential performance after resolving compatibility issues.'
    : count < total ? 'Potential performance after completing the build.' : undefined;
  const recommendations = analysis.recommendations.length > 0 && <Recommendations items={analysis.recommendations} />;
  return (
    <section className="mx-3 mb-4 rounded-xl border border-border bg-card text-sm leading-[1.55] wrap-anywhere sm:mx-6 [&_h4]:text-base [&_h4]:text-slate-50">
      <header className="relative flex flex-col gap-2 p-3 sm:flex-row sm:items-center sm:justify-between sm:p-5">
        <h3>
          <button type="button" aria-expanded={open} aria-controls={panel} onClick={() => setOpen(!open)}
            className="flex w-full cursor-pointer items-center gap-2 rounded-lg pr-6 text-left text-lg leading-tight font-semibold after:absolute after:inset-0 focus-visible:outline-2 focus-visible:outline-ring sm:pr-0">
            <Sparkles aria-hidden className="size-5 shrink-0 text-accent" />AI Build Analysis
            <ChevronDown aria-hidden className={cn('absolute right-3 size-5 motion-safe:transition-transform sm:right-5', open && 'rotate-180')} />
          </button>
        </h3>
        <ConfidenceBadge level={analysis.confidence} />
      </header>
      <div id={panel} inert={!open} className={cn('grid motion-safe:transition-[grid-template-rows] motion-safe:duration-300',
        open ? 'grid-rows-[1fr] motion-safe:starting:grid-rows-[0fr]' : 'grid-rows-[0fr]')}>
        <div className="min-h-0 overflow-hidden">
          <div className="space-y-5 px-3 pb-4 sm:px-5">
            {critical && (
              <section className="rounded-lg border border-red-400/40 bg-red-950/45 p-3 text-red-200">
                <h4 className={heading}>
                  <TriangleAlert aria-hidden className="size-5 shrink-0 text-red-300" />Critical Compatibility Issues
                </h4>
                <ul className="mt-2 list-disc space-y-1 pl-5 marker:text-red-300">
                  {failures.map(({ message }, index) => <li key={index}>{message}</li>)}
                </ul>
              </section>
            )}
            <section className="flex flex-col items-center gap-4 border-y border-border py-5 sm:flex-row sm:gap-6">
              <Score score={analysis.overallScore} />
              <div className="w-full min-w-0">
                <h4 className="text-base font-semibold">{count < total ? 'Incomplete Build' : 'Build Assessment'}</h4>
                <p lang="uk" className="my-2 whitespace-pre-line text-slate-200">{analysis.summary}</p>
                <span className="text-xs font-medium text-accent">{count} of {total} components</span>
              </div>
            </section>
            {critical && recommendations}
            <Performance scores={analysis.performance} note={note} />
            {analysis.strengths.length > 0 && (
              <section>
                <h4 className={heading}><CircleCheck aria-hidden className="size-4 text-emerald-400" />Strengths</h4>
                <ul lang="uk" className="mt-3 space-y-2 text-slate-200">
                  {analysis.strengths.map((text, i) => (
                    <li key={i} className="flex gap-2"><Check aria-hidden className="mt-0.5 size-4 shrink-0 text-emerald-400" />{text}</li>
                  ))}
                </ul>
              </section>
            )}
            {!critical && recommendations}
            <Missing {...result} />
            <Metadata {...result} />
          </div>
        </div>
      </div>
    </section>
  );
}
