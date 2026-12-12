import type { Metadata } from 'next';
import Link from 'next/link';
import { redirect } from 'next/navigation';
import { ChevronRight, LayoutDashboard, Store } from 'lucide-react';
import type { RestaurantStatus } from '@scanzaa/shared';
import { AuthCard } from '@/components/auth/AuthCard';
import { SignOutButton } from '@/components/auth/SignOutButton';
import { Badge, type BadgeProps } from '@/components/ui/Badge';
import { requireUser } from '@/lib/server-session';
import { PLATFORM_ROLE_LABEL, RESTAURANT_ROLE_LABEL } from '@/lib/session';

export const metadata: Metadata = { title: 'Choose a restaurant' };

const statusBadge: Record<RestaurantStatus, { label: string; tone: BadgeProps['tone'] } | null> = {
  ACTIVE: null,
  DRAFT: { label: 'Draft', tone: 'neutral' },
  SUSPENDED: { label: 'Suspended', tone: 'danger' },
};

const rowClass =
  'group flex items-center gap-3 rounded-xl border border-line bg-card p-4 transition-colors hover:border-brand-300 hover:bg-brand-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-600 dark:hover:border-brand-500/40 dark:hover:bg-brand-500/15';

export default async function SelectRestaurantPage() {
  const me = await requireUser();
  const { memberships, platformRole } = me;

  // Nothing to choose between: go straight in.
  if (!platformRole && memberships.length === 1) redirect(`/r/${memberships[0]!.restaurantId}`);

  if (!platformRole && memberships.length === 0) {
    return (
      <AuthCard
        title="No restaurant yet"
        description="Your account isn’t linked to a restaurant. Ask your restaurant owner to add you as staff, or contact Scanzaa support."
      >
        <SignOutButton className="w-full" />
      </AuthCard>
    );
  }

  return (
    <AuthCard title="Choose a restaurant" description={`Signed in as ${me.name}.`}>
      <ul className="flex flex-col gap-3">
        {platformRole && (
          <li>
            <Link href="/dashboard" className={rowClass}>
              <span className="grid size-10 shrink-0 place-items-center rounded-lg bg-brand-50 text-brand-700 dark:bg-brand-500/15 dark:text-brand-300">
                <LayoutDashboard className="size-5" aria-hidden />
              </span>
              <span className="min-w-0 flex-1">
                <span className="block font-medium text-ink">Platform dashboard</span>
                <span className="block text-sm text-muted">
                  {PLATFORM_ROLE_LABEL[platformRole]}
                </span>
              </span>
              <ChevronRight
                className="size-5 text-muted group-hover:text-brand-700 dark:group-hover:text-brand-300"
                aria-hidden
              />
            </Link>
          </li>
        )}
        {memberships.map((m) => {
          const status = statusBadge[m.status];
          return (
            <li key={m.restaurantId}>
              <Link href={`/r/${m.restaurantId}`} className={rowClass}>
                <span className="grid size-10 shrink-0 place-items-center rounded-lg bg-brand-50 text-brand-700 dark:bg-brand-500/15 dark:text-brand-300">
                  <Store className="size-5" aria-hidden />
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block truncate font-medium text-ink">{m.restaurantName}</span>
                  <span className="mt-0.5 flex flex-wrap items-center gap-2 text-sm text-muted">
                    {RESTAURANT_ROLE_LABEL[m.role]}
                    {status && <Badge tone={status.tone}>{status.label}</Badge>}
                  </span>
                </span>
                <ChevronRight
                  className="size-5 text-muted group-hover:text-brand-700 dark:group-hover:text-brand-300"
                  aria-hidden
                />
              </Link>
            </li>
          );
        })}
      </ul>
      <div className="mt-6 flex justify-end">
        <SignOutButton variant="ghost" />
      </div>
    </AuthCard>
  );
}
