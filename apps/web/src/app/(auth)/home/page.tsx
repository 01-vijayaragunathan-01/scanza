import { redirect } from 'next/navigation';
import { requireUser } from '@/lib/server-session';
import { homePathFor } from '@/lib/session';

/** app.scanzaa.in/ lands here (middleware): send each user to their own start page. */
export default async function HomePage() {
  const me = await requireUser();
  redirect(homePathFor(me));
}
