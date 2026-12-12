'use client';

import { useCallback, useEffect, useState } from 'react';
import type { AuthMe } from '@scanzaa/shared';
import { platformNav, restaurantNav, visibleItems, type NavItem } from '@/components/dashboard/nav';
import { apiGet, apiPost } from '@/lib/api';
import { publicEnv } from '@/lib/env';
import { homePathFor, PLATFORM_ROLE_LABEL, RESTAURANT_ROLE_LABEL } from '@/lib/session';

export type LandingLink = { key: string; label: string; href: string; icon: NavItem['icon'] };

/**
 * Who is signed in, for the landing navbar. The session cookie reaches the landing site when the API sets
 * COOKIE_DOMAIN to the shared parent domain (.scanzaa.in in production); otherwise this simply finds no
 * one. null = signed out, undefined = still checking.
 */
export function useLandingUser() {
  const [user, setUser] = useState<AuthMe | null | undefined>(undefined);

  useEffect(() => {
    let alive = true;
    apiGet<AuthMe>('/auth/me', { skipAuthRedirect: true })
      .then((me) => alive && setUser(me))
      .catch(() => alive && setUser(null));
    return () => {
      alive = false;
    };
  }, []);

  const logout = useCallback(async () => {
    try {
      await apiPost('/auth/logout', undefined, { skipAuthRedirect: true });
    } finally {
      setUser(null);
    }
  }, []);

  return { user, logout };
}

const app = (path: string) => `${publicEnv.appUrl}${path}`;

/**
 * The pages this user can open, from the same RBAC rules as the dashboard sidebar (components/dashboard/nav):
 * platform team → their platform pages; restaurant staff in one restaurant → that restaurant's pages for
 * their role; several restaurants → the restaurant picker.
 */
export function linksFor(me: AuthMe): LandingLink[] {
  if (me.platformRole) {
    return visibleItems(platformNav, [me.platformRole]).map((i) => ({
      key: i.key,
      label: i.label,
      icon: i.icon,
      href: app(`/dashboard${i.segment ? `/${i.segment}` : ''}`),
    }));
  }
  if (me.memberships.length === 1) {
    const m = me.memberships[0]!;
    return visibleItems(restaurantNav, [m.role]).map((i) => ({
      key: i.key,
      label: i.label,
      icon: i.icon,
      href: app(`/r/${m.restaurantId}${i.segment ? `/${i.segment}` : ''}`),
    }));
  }
  return [];
}

export function roleLabel(me: AuthMe): string {
  if (me.platformRole) return PLATFORM_ROLE_LABEL[me.platformRole];
  if (me.memberships.length === 1) {
    const m = me.memberships[0]!;
    return `${RESTAURANT_ROLE_LABEL[m.role]} · ${m.restaurantName}`;
  }
  return me.memberships.length > 1 ? `${me.memberships.length} restaurants` : 'No restaurant yet';
}

export const homeHref = (me: AuthMe) => app(homePathFor(me));
