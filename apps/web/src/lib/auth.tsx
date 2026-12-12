'use client';

import { createContext, useCallback, useContext, useMemo, type ReactNode } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import {
  canAny,
  type AuthMe,
  type AuthMembership,
  type LoginInput,
  type Permission,
} from '@scanzaa/shared';
import { ApiError, apiGet, apiPost } from './api';
import { disconnectSocket } from './socket';

export const meQueryKey = ['auth', 'me'] as const;

type AuthContextValue = {
  /** null = signed out; undefined = still loading. */
  user: AuthMe | null | undefined;
  isLoading: boolean;
  isAuthenticated: boolean;
  login: (input: LoginInput) => Promise<AuthMe>;
  logout: () => Promise<void>;
  /** Re-read /auth/me (after a profile or membership change). */
  refresh: () => Promise<unknown>;
  membership: (restaurantId: string) => AuthMembership | undefined;
};

const AuthContext = createContext<AuthContextValue | null>(null);

async function fetchMe(): Promise<AuthMe | null> {
  try {
    // skipAuthRedirect: being signed out is a normal answer here, not a reason to leave the page.
    return await apiGet<AuthMe>('/auth/me', { skipAuthRedirect: true });
  } catch (err) {
    if (err instanceof ApiError && err.status === 401) return null;
    throw err;
  }
}

/**
 * Who is signed in, from GET /auth/me (cookies). Mounted by the dashboard layouts, not the root layout,
 * so public tenant sites never call /auth/me.
 */
export function AuthProvider({
  children,
  initialUser,
}: {
  children: ReactNode;
  /** The user the server layout already loaded (no loading flash, no second /auth/me call). */
  initialUser?: AuthMe;
}) {
  const qc = useQueryClient();
  const me = useQuery({
    queryKey: meQueryKey,
    queryFn: fetchMe,
    staleTime: 5 * 60_000,
    initialData: initialUser,
  });

  const login = useCallback(
    async (input: LoginInput) => {
      const user = await apiPost<AuthMe>('/auth/login', input);
      qc.setQueryData(meQueryKey, user);
      return user;
    },
    [qc],
  );

  const logout = useCallback(async () => {
    try {
      await apiPost('/auth/logout', undefined, { skipAuthRedirect: true });
    } finally {
      disconnectSocket();
      qc.clear();
      qc.setQueryData(meQueryKey, null);
    }
  }, [qc]);

  const value = useMemo<AuthContextValue>(() => {
    const user = me.data;
    return {
      user,
      isLoading: me.isPending,
      isAuthenticated: Boolean(user),
      login,
      logout,
      refresh: () => me.refetch(),
      membership: (restaurantId) => user?.memberships.find((m) => m.restaurantId === restaurantId),
    };
  }, [me, login, logout]);

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

/**
 * Log out and reload on /login (a full page load drops every cached query, socket room and form state).
 * Works with or without <AuthProvider>.
 */
export async function signOut(): Promise<void> {
  try {
    await apiPost('/auth/logout', undefined, { skipAuthRedirect: true });
  } catch {
    // Cookies are cleared server-side when the call succeeds; either way, leave the dashboard.
  } finally {
    disconnectSocket();
    window.location.assign('/login');
  }
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used inside <AuthProvider>');
  return ctx;
}

/**
 * Does the signed-in user have `permission` (SCANZAA.md Part 5 matrix from @scanzaa/shared)?
 * With a restaurantId, the user's role in that restaurant counts as well as their platform role;
 * without one, only the platform role is checked. UI hint only: the API enforces the same matrix.
 */
export function usePermission(permission: Permission, restaurantId?: string): boolean {
  const { user, membership } = useAuth();
  if (!user) return false;
  const restaurantRole = restaurantId ? membership(restaurantId)?.role : undefined;
  return canAny([user.platformRole, restaurantRole], permission);
}
