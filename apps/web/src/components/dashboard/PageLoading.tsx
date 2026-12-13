import { Skeleton } from '@/components/ui/Skeleton';

/**
 * What a dashboard page shows the instant you click a link, while its data loads (loading.tsx in the dashboard
 * routes). The sidebar and top bar stay in place, so a click always answers immediately.
 */
export function PageLoading() {
  return (
    <div role="status" aria-live="polite" className="animate-pop-in">
      <span className="sr-only">Loading…</span>
      <Skeleton className="h-9 w-56" />
      <Skeleton className="mt-3 h-4 w-80 max-w-full" />
      <div className="mt-8 grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {Array.from({ length: 4 }, (_, i) => (
          <div key={i} className="rounded-2xl border border-line bg-card p-5">
            <Skeleton className="h-4 w-24" />
            <Skeleton className="mt-4 h-8 w-16" />
          </div>
        ))}
      </div>
      <div className="mt-6 space-y-3 rounded-2xl border border-line bg-card p-5">
        {Array.from({ length: 5 }, (_, i) => (
          <Skeleton key={i} className="h-5 w-full" />
        ))}
      </div>
    </div>
  );
}
