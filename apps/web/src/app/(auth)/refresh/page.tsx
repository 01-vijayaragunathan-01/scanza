import type { Metadata } from 'next';
import { safeNext } from '@/lib/session';
import { RefreshSession } from './RefreshSession';

export const metadata: Metadata = { title: 'Signing you in' };

/**
 * Guards send visitors here when the 15-minute access cookie is missing. The refresh cookie is scoped to the
 * API's /auth path, so only the browser can use it: this page calls /auth/refresh, then continues to ?next=
 * (or to /login if there is no valid session).
 */
export default async function RefreshPage({
  searchParams,
}: {
  searchParams: Promise<{ next?: string | string[] }>;
}) {
  const { next } = await searchParams;
  return <RefreshSession next={safeNext(typeof next === 'string' ? next : null, '/home')} />;
}
