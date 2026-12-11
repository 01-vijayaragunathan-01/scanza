'use client';

import { useEffect } from 'react';
import { RotateCw } from 'lucide-react';
import { Button } from '@/components/ui/Button';

/** Error boundary body for the signed-in route groups (e.g. the API is unreachable during a session check). */
export function RouteError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  useEffect(() => {
    console.error(error);
  }, [error]);

  return (
    <main id="main" className="grid min-h-[60dvh] place-items-center p-6 text-center">
      <div className="max-w-sm">
        <h1 className="font-heading text-2xl font-bold text-ink">Something went wrong</h1>
        <p className="mt-2 text-sm text-muted">
          We couldn’t load this page. Check your connection and try again.
        </p>
        <Button className="mt-6" leftIcon={<RotateCw />} onClick={reset}>
          Try again
        </Button>
      </div>
    </main>
  );
}
