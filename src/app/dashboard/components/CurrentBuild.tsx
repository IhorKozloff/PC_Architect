'use client';

import { Button } from '@/components/ui/button';
import { Component } from '@/lib/types';
import { useCallback, useState } from 'react';
import { TableParts } from './Table';
import { componentCategories } from '@/lib/constants';
import { SaveBuildDialog } from './SaveBuildDialog';

type Props = {
  build?: { id: string; name: string; selected: Record<string, Component> } | null;
};

export function CurrentBuild({ build }: Props) {
  const [selectedByCategory, setSelectedByCategory] = useState<Record<string, Component | null>>(build?.selected ?? {});
  const [saveDialogOpen, setSaveDialogOpen] = useState(false);

  const onSelectedComponent = useCallback((categoryId: string, component: Component | null) => {
    setSelectedByCategory(prev => {
      return {
        ...prev,
        [categoryId]: component
      };
    });
  }, []);

  return (
    <>
      <div className="mb-8 flex flex-col items-start justify-between gap-5 sm:flex-row sm:items-center">
        <div className="min-w-0">
          <p className="mb-3 font-mono text-xs tracking-[0.18em] text-accent">YOUR VISION. YOUR COMPONENTS.</p>
          <h1 className="text-3xl font-semibold tracking-tight text-foreground sm:text-4xl">{build ? 'Edit build' : 'Create your build'}</h1>
        </div>
        <Button
          className="h-11 px-6 motion-reduce:transition-none"
          disabled={!Object.values(selectedByCategory).some(Boolean)}
          onClick={() => setSaveDialogOpen(true)}
        >
          {build ? 'Save changes' : 'Save build'}
        </Button>
      </div>
      <div className="min-w-0 overflow-hidden rounded-2xl border border-border bg-card shadow-xl shadow-black/10">
        <TableParts
          components={componentCategories}
          onSelectedComponent={onSelectedComponent}
          selectedByCategory={selectedByCategory}
        />
        <SaveBuildDialog
          buildId={build?.id}
          defaultName={build?.name}
          redirectPath={build ? '/dashboard/builds' : undefined}
          open={saveDialogOpen}
          onOpenChange={setSaveDialogOpen}
          selectedByCategory={selectedByCategory}
        ></SaveBuildDialog>
      </div>
    </>
  );
}
