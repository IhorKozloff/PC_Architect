'use client';

import { Component } from '@/lib/types';
import { saveBuildAction, SaveBuildFromState } from '../actions';
import { useActionState, useMemo, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import { Dialog, DialogTitle, DialogContent, DialogDescription, DialogHeader, DialogFooter } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Button } from '@/components/ui/button';
import { Loader2Icon } from 'lucide-react';
import { toast } from 'sonner';
import { appConfig } from '@/config/app.config';
import { getComponentIds, getComponentIdsString } from '@/lib/utils';

const initialState: SaveBuildFromState = { status: 'idle' };

type Props = {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  selectedByCategory: Record<string, Component | null>;
  buildId?: string;
  defaultName?: string;
  redirectPath?: string;
}

export function SaveBuildDialog({
  open,
  onOpenChange,
  selectedByCategory,
  buildId,
  defaultName,
  redirectPath
}: Props) {
  const router = useRouter();
  const formRef = useRef<HTMLFormElement>(null);

  const [buildName, setBuildName] = useState(defaultName ?? '');

  const componentIds = useMemo(() => getComponentIds(selectedByCategory)
    , [selectedByCategory]);

  const handleOpenChange = (nextOpen: boolean): void => {
    if (!nextOpen) {
      setBuildName(defaultName ?? '');
    }

    onOpenChange(nextOpen);
  };

  const [ , formAction, pending] = useActionState(async (previousState: SaveBuildFromState, formData: FormData) => {
    const state = await saveBuildAction(previousState, formData).catch(() => ({
      status: 'error' as const, message: 'Failed to save build'
    }));

    if (state.status === 'success') {
      toast.success('Build saved successfully!');
      handleOpenChange(false);

      if (redirectPath) {
        router.push(redirectPath);
      } else {
        router.refresh();
      }
    } else if (state.status === 'error') {
      toast.error(state.message ?? 'Failed to save build');
    }

    return state;
  }, initialState);

  return (
    <Dialog open={open} onOpenChange={handleOpenChange}>
      <DialogContent className="max-h-[85svh] overflow-y-auto border border-border ring-0 motion-reduce:animate-none [&_[data-slot=dialog-title]]:text-xl [&_[data-slot=dialog-title]]:leading-snug [&_[data-slot=dialog-description]]:text-muted-foreground">
        <DialogHeader className="pr-8">
          <DialogTitle>{appConfig.TEXT.DASHBOARD.SAVE_BUILD_DIALOG.title}</DialogTitle>
          <DialogDescription>{appConfig.TEXT.DASHBOARD.SAVE_BUILD_DIALOG.description}</DialogDescription>
        </DialogHeader>

        <form ref={formRef} action={formAction} className="space-y-4">
          <Input
            aria-label={appConfig.TEXT.DASHBOARD.SAVE_BUILD_DIALOG.buildNameInputAriaLabel}
            className="h-11 focus-visible:border-input focus-visible:ring-0 motion-reduce:transition-none"
            name="name"
            placeholder={appConfig.TEXT.DASHBOARD.SAVE_BUILD_DIALOG.placeholder}
            value={buildName}
            maxLength={100}
            required
            onChange={(event) => setBuildName(event.target.value)}
          />
          {buildId && <input type="hidden" name="buildId" value={buildId} />}
          <input type="hidden" name="componentIds" value={getComponentIdsString(componentIds)} />

          <DialogFooter className="border-border bg-background/60" id="save-build-modal-window">
            <Button className="h-11 px-5 motion-reduce:transition-none" type="submit" disabled={pending || componentIds.length === 0} aria-busy={pending}>
              <span className="grid place-items-center">
                <span aria-hidden={pending} className={`col-start-1 row-start-1 ${pending ? 'invisible' : ''}`}>
                  {appConfig.TEXT.DASHBOARD.SAVE_BUILD_DIALOG.ctaBtn.save}
                </span>
                <span aria-hidden={!pending} className={`col-start-1 row-start-1 flex items-center gap-1 text-xs ${pending ? '' : 'invisible'}`}>
                  {appConfig.TEXT.DASHBOARD.SAVE_BUILD_DIALOG.ctaBtn.save}
                  <Loader2Icon aria-hidden="true" className={`size-3 ${pending ? 'motion-safe:animate-spin' : ''}`} />
                </span>
              </span>
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
