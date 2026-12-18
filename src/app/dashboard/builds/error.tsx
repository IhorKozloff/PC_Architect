'use client';

import { Button } from '@/components/ui/button';

export default function BuildsError({ reset }: { reset: () => void }) {
  return (
    <div role="alert" className="space-y-4">
      <p>Unable to load builds.</p>
      <Button className="h-11" onClick={reset}>Try again</Button>
    </div>
  );
}
