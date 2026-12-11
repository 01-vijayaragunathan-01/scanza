import type { Metadata } from 'next';
import { AuthCard } from '@/components/auth/AuthCard';
import { requireUser } from '@/lib/server-session';
import { homePathFor, safeNext } from '@/lib/session';
import { ChangePasswordForm } from './ChangePasswordForm';

export const metadata: Metadata = { title: 'Change password' };

export default async function ChangePasswordPage({
  searchParams,
}: {
  searchParams: Promise<{ next?: string | string[] }>;
}) {
  const me = await requireUser({ allowPasswordChange: true });
  const { next } = await searchParams;
  const done = safeNext(typeof next === 'string' ? next : null, homePathFor(me));
  const forced = me.mustChangePassword;

  return (
    <AuthCard
      title={forced ? 'Choose a new password' : 'Change password'}
      description={
        forced
          ? 'You signed in with a temporary password. Pick your own before you continue.'
          : `Signed in as ${me.email}. You stay signed in here; your other devices will be signed out.`
      }
    >
      <ChangePasswordForm done={done} forced={forced} />
    </AuthCard>
  );
}
