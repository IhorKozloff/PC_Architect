import { CompatibilityReport } from './CompatibilityReport';
import { AnalysisResult, AnalyzeButton, useBuildAnalysis } from './BuildAnalysis';
import Link from 'next/link';
import { ChevronDown, Copy, Globe, Lock, PcCase, Pencil, Trash2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { componentCategories } from '@/lib/constants';
import { cn, formatUsd } from '@/lib/utils';
import { iconMap } from '../components/category-icons';
import type { Operation } from './actions';
import type { SavedBuild } from './data';

const date = new Intl.DateTimeFormat('en-US', { dateStyle: 'medium', timeZone: 'UTC' });
const price = (amount: number | null) => amount === null ? 'Unavailable' : formatUsd(amount);

function Details({ build }: { build: SavedBuild }) {
  return (
    <>
      <table className="w-full table-fixed text-left text-sm wrap-anywhere">
        <caption className="sr-only">Selected components and prices in USD</caption>
        <tbody>
          {build.parts.map(part => {
            const category = componentCategories.find(item => item.id === part.category)!;
            const Icon = iconMap[category.icon];
            return (
              <tr key={part.id} className="border-b border-border">
                <th scope="row" className="w-1/2 py-3 font-medium sm:w-1/4">
                  <span className="flex items-center gap-2 text-accent"><Icon aria-hidden className="size-4 shrink-0" />{category.name}</span>
                  <span className="mt-1 block sm:hidden">{part.name}</span>
                </th>
                <td className="hidden sm:table-cell">{part.name}</td>
                <td className="text-right font-mono sm:w-1/5">{price(part.price)}</td>
              </tr>
            );
          })}
        </tbody>
        <tfoot>
          <tr>
            <th className="py-3">Total (USD)</th>
            <td className="hidden sm:table-cell" />
            <td className="text-right font-mono font-semibold">{price(build.total)}</td>
          </tr>
        </tfoot>
      </table>
      <CompatibilityReport checks={build.checks} />
    </>
  );
}

type Props = {
  build: SavedBuild;
  explore: boolean;
  expanded: boolean;
  pending: boolean;
  toggle: () => void;
  act: (operation: Operation) => void;
};

export function BuildCard(props: Props) {
  const { id, parts, analysisAccess } = props.build;
  // Remount on selection changes so late responses stay with the previous build.
  const key = JSON.stringify([id, analysisAccess, parts.map(part => part.id).sort()]);
  return <BuildCardContent key={key} {...props} />;
}

function BuildCardContent({ build, explore, expanded, pending, toggle, act }: Props) {
  const panel = 'parts-' + build.id;
  const analysis = useBuildAnalysis(build.id);
  return (
    <article className={cn('rounded-2xl border border-border bg-card motion-safe:transition-colors',
      !expanded && 'hover:border-accent/40')}>
      <h2>
        <button type="button" aria-expanded={expanded} aria-controls={panel} onClick={toggle}
          className="grid w-full cursor-pointer grid-cols-[auto_minmax(0,1fr)_auto] items-center gap-x-3 gap-y-1 rounded-2xl p-4 text-left hover:bg-accent/5 focus-visible:outline-2 focus-visible:outline-ring sm:grid-cols-[auto_minmax(0,1fr)_auto_auto] sm:gap-x-5 sm:px-6">
          <PcCase aria-hidden className="row-span-2 size-6 text-accent sm:size-8" />
          <span className="font-semibold wrap-anywhere">{build.name}</span>
          <span className="col-start-2 text-xs text-muted-foreground">
            {build.author && <span className="mr-2 wrap-anywhere">By {build.author}</span>}
            {date.format(build.createdAt)} <span className="ml-2 inline-block text-accent">{build.parts.length} {build.parts.length === 1 ? 'part' : 'parts'}</span>
            {build.owned && (
              <span className={cn('ml-2 inline-block', build.isPublic ? 'text-emerald-300' : 'text-slate-300')}>
                {build.isPublic ? 'Public' : 'Private'}
              </span>
            )}
          </span>
          <span className="col-start-2 font-mono font-semibold sm:col-start-3 sm:row-span-2 sm:row-start-1">{price(build.total)}</span>
          <ChevronDown aria-hidden className={cn('col-start-3 row-span-2 row-start-1 size-5 motion-safe:transition-transform sm:col-start-4', expanded && 'rotate-180')} />
        </button>
      </h2>
      <div id={panel} inert={!expanded} className={cn('grid motion-safe:transition-[grid-template-rows] motion-safe:duration-300',
        expanded ? 'grid-rows-[1fr]' : 'grid-rows-[0fr]')}>
        <div className="min-h-0 overflow-hidden">
          <div className="border-y border-border bg-background/50 px-4 pb-5 sm:px-6">
            <Details build={build} />
          </div>
          <div className="grid grid-cols-1 gap-2 p-4 min-[380px]:grid-cols-2 sm:flex sm:flex-wrap sm:px-6 [&>*]:h-11 [&>*]:motion-reduce:transition-none">
            {build.owned && <Button disabled={pending} variant="outline" onClick={() => act('rename')}><Pencil />Rename</Button>}
            {build.canCopy ? (
              <Button disabled={pending} variant="outline" onClick={() => act('duplicate')}>
                <Copy />{explore ? 'Copy build' : 'Duplicate'}
              </Button>
            ) : (
              <span tabIndex={0} role="group" aria-label="Copy build" aria-describedby={panel + '-hint'}
                className="group relative cursor-not-allowed rounded-lg focus-visible:outline-2 focus-visible:outline-ring">
                <Button disabled variant="outline" className="h-full w-full" aria-describedby={panel + '-hint'}>
                  <Copy />Copy build
                </Button>
                <span role="tooltip" id={panel + '-hint'}
                  className="absolute bottom-full left-0 z-10 hidden w-48 rounded-lg border border-border bg-popover px-3 py-2 text-sm text-popover-foreground shadow-lg group-hover:block group-focus-within:block">
                  Log in to copy this build.
                </span>
              </span>
            )}
            {build.owned && (
              <>
                <Button disabled={pending} variant="outline" className="col-span-full"
                  onClick={() => act(build.isPublic ? 'unpublish' : 'publish')}>
                  {build.isPublic ? <><Lock />Make private</> : <><Globe />Make public</>}
                </Button>
                <Button disabled={pending} variant="outline" className="text-red-300" onClick={() => act('delete')}><Trash2 />Delete</Button>
              </>
            )}
            {build.analysisAccess && <AnalyzeButton analysis={analysis} guest={build.analysisAccess === 'guest'} />}
            {build.owned && (
              <Button className="sm:ml-auto" nativeButton={false} render={<Link href={'/dashboard?edit=' + encodeURIComponent(build.id)} />}>Edit build</Button>
            )}
          </div>
          {build.analysisAccess === 'allowed' && <AnalysisResult analysis={analysis} />}
        </div>
      </div>
    </article>
  );
}
