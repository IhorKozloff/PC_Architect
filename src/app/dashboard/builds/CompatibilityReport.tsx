import { ChevronDown } from 'lucide-react';
import type { BuildCheckStatus } from '@/lib/build-validation';
import type { SavedBuild } from './data';

const statuses = ['passed', 'failed', 'warning', 'unknown'] as const;
const colors: Record<BuildCheckStatus, string> = {
  passed: 'text-emerald-300', failed: 'text-red-300',
  warning: 'text-amber-300', unknown: 'text-muted-foreground'
};

export function CompatibilityReport({ checks }: { checks: SavedBuild['checks'] }) {
  const counts = { passed: 0, failed: 0, warning: 0, unknown: 0 };
  for (const check of checks) counts[check.status]++;

  return (
    <details className="group mt-2 rounded-xl border border-border bg-card">
      <summary className="flex cursor-pointer list-none flex-wrap items-center gap-3 rounded-xl p-3 focus-visible:outline-2 focus-visible:outline-ring [&::-webkit-details-marker]:hidden">
        <span className="text-sm font-semibold">Compatibility Report</span>
        <span className="order-last grid w-full grid-cols-2 gap-2 text-xs sm:order-none sm:ml-auto sm:w-auto sm:grid-cols-4 sm:gap-4">
          {statuses.map(status => (
            <span key={status} className={colors[status]}>
              <span className="capitalize">{status}</span> <strong className="font-mono">{counts[status]}</strong>
            </span>
          ))}
        </span>
        <ChevronDown aria-hidden className="ml-auto size-4 group-open:rotate-180 motion-safe:transition-transform sm:ml-0" />
      </summary>
      <ul className="space-y-2 border-t border-border p-3 text-sm">
        {checks.map(check => (
          <li key={check.ruleId} className="flex flex-col gap-1 wrap-anywhere sm:flex-row sm:gap-3">
            <span className={`w-20 shrink-0 font-mono capitalize ${colors[check.status]}`}>{check.status}</span>
            {check.message}
          </li>
        ))}
      </ul>
    </details>
  );
}
