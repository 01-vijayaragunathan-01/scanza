import type { Metadata } from 'next';
import { redirect } from 'next/navigation';
import { AuthCard } from '@/components/auth/AuthCard';
import { getSession } from '@/lib/server-session';
import { afterLoginPath } from '@/lib/session';
import { LoginForm } from './LoginForm';

export const metadata: Metadata = { title: 'Log in' };

export default async function LoginPage({
  searchParams,
}: {
  searchParams: Promise<{ next?: string | string[] }>;
}) {
  const { next: rawNext } = await searchParams;
  const next = typeof rawNext === 'string' ? rawNext : undefined;

  // Already signed in: skip the form.
  const session = await getSession();
  if (session.status === 'ok') redirect(afterLoginPath(session.me, next));

  return (
    <AuthCard
      title="Log in to Scanzaa"
      description="Use the email and password your restaurant or the Scanzaa team gave you."
    >
      <LoginForm next={next} />
    </AuthCard>
  );
}
