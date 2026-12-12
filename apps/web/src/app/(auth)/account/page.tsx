import type { Metadata } from 'next';
import Link from 'next/link';
import { ArrowLeft, KeyRound } from 'lucide-react';
import { AuthCard } from '@/components/auth/AuthCard';
import { SignOutButton } from '@/components/auth/SignOutButton';
import { Avatar } from '@/components/ui/Avatar';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { requireUser } from '@/lib/server-session';
import { homePathFor, PLATFORM_ROLE_LABEL, RESTAURANT_ROLE_LABEL } from '@/lib/session';

export const metadata: Metadata = { title: 'Your account' };

export default async function AccountPage() {
  const me = await requireUser();

  return (
    <AuthCard title="Your account">
      <div className="flex items-center gap-4">
        <Avatar name={me.name} size="lg" />
        <div className="min-w-0">
          <p className="truncate font-medium text-ink">{me.name}</p>
          <p className="truncate text-sm text-muted">{me.email}</p>
          {me.phone && <p className="text-sm text-muted">{me.phone}</p>}
        </div>
      </div>

      <dl className="mt-6 divide-y divide-line rounded-xl border border-line text-sm">
        {me.platformRole && (
          <div className="flex items-center justify-between gap-3 p-3">
            <dt className="text-muted">Scanzaa team</dt>
            <dd>
              <Badge tone="brand">{PLATFORM_ROLE_LABEL[me.platformRole]}</Badge>
            </dd>
          </div>
        )}
        {me.memberships.map((m) => (
          <div key={m.restaurantId} className="flex items-center justify-between gap-3 p-3">
            <dt className="truncate text-ink">{m.restaurantName}</dt>
            <dd>
              <Badge tone="brand">{RESTAURANT_ROLE_LABEL[m.role]}</Badge>
            </dd>
          </div>
        ))}
      </dl>

      <div className="mt-6 flex flex-col gap-3 sm:flex-row sm:flex-wrap">
        <Button asChild variant="outline" leftIcon={<ArrowLeft />}>
          <Link href={homePathFor(me)}>Back</Link>
        </Button>
        <Button asChild variant="outline" leftIcon={<KeyRound />}>
          <Link href="/change-password?next=/account">Change password</Link>
        </Button>
        <SignOutButton variant="ghost" className="sm:ml-auto" />
      </div>
    </AuthCard>
  );
}
