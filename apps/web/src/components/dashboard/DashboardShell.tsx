'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useEffect, useState, type ReactNode } from 'react';
import {
  ArrowLeft,
  Menu as MenuIcon,
  PanelLeftClose,
  PanelLeftOpen,
  UserRound,
} from 'lucide-react';
import type { RestaurantRole } from '@scanzaa/shared';
import { Logo } from '@/components/brand/Logo';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { Drawer } from '@/components/ui/Drawer';
import { useAuth } from '@/lib/auth';
import { cn } from '@/lib/cn';
import { PLATFORM_ROLE_LABEL, RESTAURANT_ROLE_LABEL } from '@/lib/session';
import { Breadcrumbs } from './Breadcrumbs';
import { platformNav, restaurantNav, SIDEBAR_COOKIE, visibleItems, type NavItem } from './nav';
import { ThemeToggle } from '@/components/brand/ThemeToggle';
import { UserMenu } from './UserMenu';

export type ShellScope =
  | { kind: 'platform' }
  | {
      kind: 'restaurant';
      restaurantId: string;
      restaurantName: string;
      /** Member role; null for a platform admin who isn't a member. */
      role: RestaurantRole | null;
    };

/** Roles that get the phone bottom bar (they work on their feet; SCANZAA.md Prompt 14). */
const BOTTOM_NAV_ROLES: readonly RestaurantRole[] = ['WAITER', 'CHEF'];

/**
 * Dashboard frame for /dashboard (platform) and /r/[restaurantId] (restaurant): collapsible sidebar (desktop),
 * slide-in menu (phones/tablets), top bar with breadcrumbs and the account menu, and a bottom bar for
 * waiters and chefs on phones. Nav items follow the permission matrix.
 */
export function DashboardShell({
  scope,
  defaultCollapsed,
  children,
}: {
  scope: ShellScope;
  defaultCollapsed: boolean;
  children: ReactNode;
}) {
  const { user } = useAuth();
  const pathname = usePathname();
  const [collapsed, setCollapsed] = useState(defaultCollapsed);
  const [drawerOpen, setDrawerOpen] = useState(false);

  // Close the phone menu after navigating.
  useEffect(() => setDrawerOpen(false), [pathname]);

  const inRestaurant = scope.kind === 'restaurant';
  const basePath = inRestaurant ? `/r/${scope.restaurantId}` : '/dashboard';
  const baseLabel = inRestaurant ? scope.restaurantName : 'Dashboard';
  const allItems = inRestaurant ? restaurantNav : platformNav;
  const roles = [user?.platformRole, inRestaurant ? scope.role : undefined];
  const items = visibleItems(allItems, roles);

  const roleLabel =
    inRestaurant && scope.role
      ? RESTAURANT_ROLE_LABEL[scope.role]
      : user?.platformRole
        ? PLATFORM_ROLE_LABEL[user.platformRole]
        : '';

  const hrefOf = (item: NavItem) => (item.segment ? `${basePath}/${item.segment}` : basePath);
  // The active item is the longest matching one ("My orders" wins over "Tables" on /waiter/orders).
  const active = items
    .filter((i) => {
      const href = hrefOf(i);
      return pathname === href || (i.segment !== '' && pathname.startsWith(`${href}/`));
    })
    .sort((a, b) => b.segment.length - a.segment.length)[0];

  const toggleCollapsed = () => {
    const next = !collapsed;
    setCollapsed(next);
    document.cookie = `${SIDEBAR_COOKIE}=${next ? 'collapsed' : 'expanded'}; path=/; max-age=31536000; samesite=lax`;
  };

  const bottomNav = inRestaurant && scope.role != null && BOTTOM_NAV_ROLES.includes(scope.role);

  const navList = (compact: boolean) => (
    <ul className="flex flex-col gap-1">
      {items.map((item) => {
        const Icon = item.icon;
        const isActive = active?.key === item.key;
        return (
          <li key={item.key}>
            <Link
              href={hrefOf(item)}
              aria-current={isActive ? 'page' : undefined}
              title={compact ? item.label : undefined}
              className={cn(
                'relative flex h-10 items-center gap-3 rounded-lg px-3 text-sm font-medium transition-colors',
                'focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-600',
                isActive
                  ? 'bg-brand-50 text-brand-800 before:absolute before:inset-y-2 before:left-0 before:w-1 before:rounded-full before:bg-brand-600 dark:bg-brand-500/15 dark:text-brand-300'
                  : 'text-ink/80 hover:bg-surface hover:text-ink',
                compact && 'justify-center px-0',
              )}
            >
              <Icon className="size-5 shrink-0" aria-hidden />
              <span className={cn('truncate', compact && 'sr-only')}>{item.label}</span>
            </Link>
          </li>
        );
      })}
    </ul>
  );

  const context = (compact: boolean) =>
    inRestaurant ? (
      <div className={cn('flex flex-col gap-2', compact && 'items-center')}>
        {user?.platformRole && (
          <Link
            href="/dashboard"
            title={compact ? 'Platform dashboard' : undefined}
            className={cn(
              'inline-flex items-center gap-1.5 rounded text-xs font-medium text-brand-700 hover:text-brand-800 focus-visible:outline-2 focus-visible:outline-brand-600 dark:text-brand-300 dark:hover:text-brand-300',
            )}
          >
            <ArrowLeft className="size-3.5" aria-hidden />
            <span className={cn(compact && 'sr-only')}>Platform dashboard</span>
          </Link>
        )}
        {!compact && (
          <div className="rounded-xl border border-brand-100 bg-brand-50/60 p-3 dark:border-brand-500/20 dark:bg-brand-500/15">
            <p className="truncate text-sm font-semibold text-ink" title={scope.restaurantName}>
              {scope.restaurantName}
            </p>
            <Badge tone="brand" className="mt-1.5">
              {scope.role
                ? RESTAURANT_ROLE_LABEL[scope.role]
                : user?.platformRole === 'SUPER_ADMIN'
                  ? 'Super Admin · full access'
                  : 'Admin · full access'}
            </Badge>
          </div>
        )}
      </div>
    ) : null;

  return (
    <div className="app-glow min-h-dvh bg-surface">
      <a
        href="#main"
        className="sr-only z-50 rounded-lg bg-card px-4 py-2 text-sm font-medium text-brand-800 shadow-pop focus:not-sr-only focus:fixed focus:left-4 focus:top-4 dark:text-brand-300"
      >
        Skip to content
      </a>

      {/* Desktop sidebar */}
      <aside
        className={cn(
          'fixed inset-y-0 left-0 z-30 hidden flex-col border-r border-line bg-card transition-[width] duration-200 motion-reduce:transition-none lg:flex',
          collapsed ? 'w-[4.5rem]' : 'w-64',
        )}
      >
        <div
          className={cn(
            'flex h-16 shrink-0 items-center border-b border-line',
            collapsed ? 'justify-center' : 'px-5',
          )}
        >
          <Link
            href={basePath}
            aria-label="Scanzaa dashboard home"
            className="rounded-lg focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-600"
          >
            <Logo className={cn(collapsed && '[&>span]:sr-only')} />
          </Link>
        </div>
        <div className="flex min-h-0 flex-1 flex-col gap-4 overflow-y-auto p-3">
          {context(collapsed)}
          <nav aria-label="Dashboard">{navList(collapsed)}</nav>
        </div>
        <div className={cn('border-t border-line p-3', collapsed && 'flex justify-center')}>
          <Button
            variant="ghost"
            size={collapsed ? 'icon' : 'md'}
            onClick={toggleCollapsed}
            aria-label={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
            aria-expanded={!collapsed}
            leftIcon={collapsed ? undefined : <PanelLeftClose />}
            className={cn(!collapsed && 'w-full justify-start text-muted')}
          >
            {collapsed ? <PanelLeftOpen /> : 'Collapse'}
          </Button>
        </div>
      </aside>

      {/* Phone / tablet menu */}
      <Drawer
        open={drawerOpen}
        onClose={() => setDrawerOpen(false)}
        side="left"
        size="sm"
        title="Menu"
      >
        <div className="flex flex-col gap-4">
          {context(false)}
          <nav aria-label="Dashboard">{navList(false)}</nav>
        </div>
      </Drawer>

      <div
        className={cn(
          'flex min-h-dvh flex-col transition-[padding] duration-200 motion-reduce:transition-none',
          collapsed ? 'lg:pl-[4.5rem]' : 'lg:pl-64',
        )}
      >
        <header className="sticky top-0 z-20 flex h-16 items-center gap-2 border-b border-line bg-card/90 px-3 backdrop-blur sm:gap-3 sm:px-6">
          <Button
            variant="ghost"
            size="icon"
            className="lg:hidden"
            aria-label="Open menu"
            aria-expanded={drawerOpen}
            onClick={() => setDrawerOpen(true)}
          >
            <MenuIcon />
          </Button>
          <div className="min-w-0 flex-1">
            <Breadcrumbs basePath={basePath} baseLabel={baseLabel} items={allItems} />
          </div>
          <ThemeToggle />
          <UserMenu roleLabel={roleLabel} inRestaurant={inRestaurant} />
        </header>

        <main id="main" className={cn('flex-1 p-4 sm:p-6 lg:p-8', bottomNav && 'pb-24 lg:pb-8')}>
          {children}
        </main>
      </div>

      {bottomNav && (
        <nav
          aria-label="Quick"
          className="fixed inset-x-0 bottom-0 z-30 border-t border-line bg-card/95 pb-[env(safe-area-inset-bottom)] backdrop-blur lg:hidden"
        >
          <ul className="flex">
            {[...items, { key: 'account', label: 'Account', segment: '', icon: UserRound }].map(
              (item) => {
                const Icon = item.icon;
                const href = item.key === 'account' ? '/account' : hrefOf(item);
                const isActive = active?.key === item.key;
                return (
                  <li key={item.key} className="flex-1">
                    <Link
                      href={href}
                      aria-current={isActive ? 'page' : undefined}
                      className={cn(
                        'flex h-16 flex-col items-center justify-center gap-1 text-xs font-medium',
                        'focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-brand-600',
                        isActive
                          ? 'text-brand-800 dark:text-brand-300'
                          : 'text-muted hover:text-ink',
                      )}
                    >
                      <Icon
                        className={cn('size-6', isActive && 'text-brand-700 dark:text-brand-300')}
                        aria-hidden
                      />
                      {item.label}
                    </Link>
                  </li>
                );
              },
            )}
          </ul>
        </nav>
      )}
    </div>
  );
}
