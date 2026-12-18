'use client';

import { useState, useTransition } from 'react';
import Link from 'next/link';
import { Plus, Search } from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogTitle } from '@/components/ui/dialog';
import { manageBuild, type Operation } from './actions';
import type { SavedBuild } from './data';
import { BuildCard } from './BuildCard';

const messages = {
  delete: 'Build deleted', rename: 'Build renamed', duplicate: 'Build duplicated',
  publish: 'Build made public', unpublish: 'Build made private'
};

function NewBuild({ first = false }) {
  return (
    <Button className="h-11 px-3 sm:px-5" nativeButton={false} render={<Link href="/dashboard" />}>
      <Plus aria-hidden />{first ? 'Create your first build' : 'New build'}
    </Button>
  );
}

export function BuildList({ builds, explore = false }: { builds: SavedBuild[]; explore?: boolean }) {
  const [query, setQuery] = useState('');
  const [sort, setSort] = useState('newest');
  const [expanded, setExpanded] = useState<string | null>(null);
  const [modal, setModal] = useState<{ operation: 'rename' | 'delete'; build: SavedBuild } | null>(null);
  const [pending, startTransition] = useTransition();
  const deleting = modal?.operation === 'delete';

  const visible = builds.filter(build => build.name.toLowerCase().includes(query.trim().toLowerCase()))
    .sort((a, b) => {
      const date = b.createdAt.getTime() - a.createdAt.getTime();
      if (sort === 'newest') return date;
      if (sort === 'oldest') return -date;
      if (a.total === null || b.total === null) return Number(a.total === null) - Number(b.total === null);
      return sort === 'low' ? a.total - b.total : b.total - a.total;
    });

  function run(operation: Operation, build: SavedBuild, name?: string) {
    if (pending) return;
    startTransition(async () => {
      try {
        const result = await manageBuild(operation, build.id, name);
        if (!result.success) {
          toast.error(result.error);
          return;
        }
        setModal(null);
        if (operation === 'delete') setExpanded(null);
        toast.success(explore && operation === 'duplicate' ? 'Copy saved to My Builds' : messages[operation]);
      } catch {
        toast.error('Unable to change this build. Please try again.');
      }
    });
  }

  return (
    <section className="mx-auto max-w-5xl">
      <div className="mb-6 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight sm:text-4xl">{explore ? 'Explore Builds' : 'My Builds'}</h1>
          <p className="mt-1 font-mono text-xs text-accent">{builds.length} {explore ? 'public' : 'saved'} {builds.length === 1 ? 'build' : 'builds'}</p>
        </div>
        {!explore && <NewBuild />}
      </div>
      {builds.length === 0 ? (
        <div className="space-y-5 rounded-2xl border border-border bg-card px-3 py-16 text-center">
          {explore ? <p>No public builds available yet.</p> : (
            <>
              <p>You haven&apos;t saved any builds yet.</p>
              <NewBuild first />
            </>
          )}
        </div>
      ) : (
        <>
          <div className="mb-5 flex flex-col gap-3 sm:flex-row">
            <label className="relative min-w-0 flex-1">
              <Search aria-hidden className="absolute top-3 left-3 size-5 text-muted-foreground" />
              <Input type="search" aria-label="Search builds" placeholder="Search by name" className="h-11 pl-10"
                value={query} onChange={event => setQuery(event.target.value)} />
            </label>
            <select aria-label="Sort builds" className="h-11 rounded-lg border border-input bg-card px-3 text-sm focus-visible:outline-2 focus-visible:outline-ring"
              value={sort} onChange={event => setSort(event.target.value)}>
              <option value="newest">Newest first</option>
              <option value="oldest">Oldest first</option>
              <option value="low">Price: low to high</option>
              <option value="high">Price: high to low</option>
            </select>
          </div>
          <div className="space-y-3">
            {!visible.length && <p role="status" className="py-10 text-center">No builds match your search.</p>}
            {visible.map(build => (
              <BuildCard key={build.id} build={build} explore={explore} expanded={expanded === build.id} pending={pending}
                toggle={() => setExpanded(expanded === build.id ? null : build.id)}
                act={operation => operation === 'rename' || operation === 'delete'
                  ? setModal({ operation, build }) : run(operation, build)} />
            ))}
          </div>
        </>
      )}
      <Dialog open={!!modal} onOpenChange={open => { if (!open && !pending) setModal(null); }}>
        {modal && (
          <DialogContent className="max-h-[85svh] overflow-y-auto motion-reduce:animate-none">
            <DialogTitle>{deleting ? 'Delete build?' : 'Rename build'}</DialogTitle>
            <DialogDescription className="wrap-anywhere">
              {deleting ? `Delete "${modal.build.name}"? This cannot be undone.` : 'Choose a new name for this build.'}
            </DialogDescription>
            <form className="space-y-5" onSubmit={event => {
              event.preventDefault();
              run(modal.operation, modal.build, new FormData(event.currentTarget).get('name')?.toString());
            }}>
              {!deleting && <Input className="h-11" required maxLength={100} aria-label="Build name" name="name" defaultValue={modal.build.name} />}
              <DialogFooter>
                <Button className="h-11" type="button" variant="outline" disabled={pending} onClick={() => setModal(null)}>Cancel</Button>
                <Button className="h-11" type="submit" variant={deleting ? 'destructive' : 'default'} disabled={pending}>
                  {deleting ? 'Delete' : 'Rename'}
                </Button>
              </DialogFooter>
            </form>
          </DialogContent>
        )}
      </Dialog>
    </section>
  );
}
