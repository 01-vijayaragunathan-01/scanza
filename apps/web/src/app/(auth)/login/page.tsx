import type { Metadata } from 'next';
import { redirect } from 'next/navigation';
import { AuthCard } from '@/components/auth/AuthCard';
import { getSession, getStaffSite } from '@/lib/server-session';
import { afterLoginPath } from '@/lib/session';
import { LoginForm } from './LoginForm';

export async function generateMetadata(): Promise<Metadata> {
  const site = await getStaffSite();
  return { title: site ? `Staff sign in · ${site.name}` : 'Log in' };
}

export default async function LoginPage({
  searchParams,
}: {
  searchParams: Promise<{ next?: string | string[] }>;
}) {
  const { next: rawNext } = await searchParams;
  const next = typeof rawNext === 'string' ? rawNext : undefined;

  const site = await getStaffSite();
  // Already signed in: skip the form.
  const session = await getSession();
  if (session.status === 'ok') redirect(afterLoginPath(session.me, next));

  return site ? (
    <AuthCard
      title="Staff sign in"
      description={`For ${site.name}’s owner and staff: use the email and password you were given.`}
    >
      <LoginForm next={next} restaurant={site.slug} />
    </AuthCard>
  ) : (
    <AuthCard
      title="Log in to Scanzaa"
      description="For the Scanzaa team. Restaurant staff sign in on their own restaurant’s website."
    >
      <LoginForm next={next} />
    </AuthCard>
  );
}
