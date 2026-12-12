import type { Metadata } from 'next';
import type { ReactNode } from 'react';
import { cookies } from 'next/headers';
import { redirect } from 'next/navigation';
import { ScanzaaTheme } from '@/components/brand/ScanzaaTheme';
import { DashboardShell } from '@/components/dashboard/DashboardShell';
import { SIDEBAR_COOKIE } from '@/components/dashboard/nav';
import { AuthProvider } from '@/lib/auth';
import { requireUser } from '@/lib/server-session';
import { homePathFor } from '@/lib/session';

export const metadata: Metadata = {
  title: { template: '%s · Scanzaa dashboard', default: 'Dashboard' },
  robots: { index: false, follow: false },
};

/** Platform team only (Super Admin, Admin, Sales Executive); restaurant staff go to their own start page. */
export default async function PlatformLayout({ children }: { children: ReactNode }) {
  const me = await requireUser();
  if (!me.platformRole) redirect(homePathFor(me));
  const collapsed = (await cookies()).get(SIDEBAR_COOKIE)?.value === 'collapsed';

  return (
    <AuthProvider initialUser={me}>
      <ScanzaaTheme />
      <DashboardShell scope={{ kind: 'platform' }} defaultCollapsed={collapsed}>
        {children}
      </DashboardShell>
    </AuthProvider>
  );
}
