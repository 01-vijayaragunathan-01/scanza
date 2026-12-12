import type { Metadata } from 'next';
import type { ReactNode } from 'react';
import { cookies } from 'next/headers';
import { notFound } from 'next/navigation';
import { ScanzaaTheme } from '@/components/brand/ScanzaaTheme';
import { DashboardShell } from '@/components/dashboard/DashboardShell';
import { restaurantAccess, SIDEBAR_COOKIE } from '@/components/dashboard/nav';
import { AuthProvider } from '@/lib/auth';
import { getRestaurantName, requireUser } from '@/lib/server-session';

export const metadata: Metadata = {
  title: { template: '%s · Scanzaa', default: 'Restaurant' },
  robots: { index: false, follow: false },
};

/**
 * Restaurant staff dashboard. Members of this restaurant, plus Super Admins / Admins (same rule as the API's
 * requireRestaurantRole). Anyone else gets a 404, so restaurant ids can't be probed.
 */
export default async function RestaurantLayout({
  children,
  params,
}: {
  children: ReactNode;
  params: Promise<{ restaurantId: string }>;
}) {
  const { restaurantId } = await params;
  const me = await requireUser();
  const access = restaurantAccess(me, restaurantId);
  if (!access) notFound();

  const restaurantName = access.restaurantName ?? (await getRestaurantName(restaurantId));
  const collapsed = (await cookies()).get(SIDEBAR_COOKIE)?.value === 'collapsed';

  return (
    <AuthProvider initialUser={me}>
      <ScanzaaTheme />
      <DashboardShell
        scope={{ kind: 'restaurant', restaurantId, restaurantName, role: access.role }}
        defaultCollapsed={collapsed}
      >
        {children}
      </DashboardShell>
    </AuthProvider>
  );
}
