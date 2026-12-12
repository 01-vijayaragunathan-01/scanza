'use client';

import { useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { Spinner } from '@/components/ui/Spinner';
import { refreshSession } from '@/lib/api';
import { withNext } from '@/lib/session';

export function RefreshSession({ next }: { next: string }) {
  const router = useRouter();

  useEffect(() => {
    let cancelled = false;
    // refreshSession is single-flight, so React's dev double-effect still rotates the token only once.
    void refreshSession().then((ok) => {
      if (!cancelled) router.replace(ok ? next : withNext('/login', next));
    });
    return () => {
      cancelled = true;
    };
  }, [next, router]);

  return (
    <div
      role="status"
      className="flex flex-col items-center gap-3 rounded-2xl border border-brand-100 bg-card p-10 text-sm text-muted shadow-card dark:border-brand-500/20"
    >
      <Spinner className="size-6 text-brand-600 dark:text-brand-400" />
      Checking your session…
    </div>
  );
}
