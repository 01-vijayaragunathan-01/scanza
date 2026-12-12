'use client';

import { usePathname } from 'next/navigation';
import {
  ArrowLeftRight,
  ChevronDown,
  KeyRound,
  LayoutDashboard,
  LogOut,
  UserRound,
} from 'lucide-react';
import { Avatar } from '@/components/ui/Avatar';
import { Menu, type MenuItem } from '@/components/ui/Menu';
import { signOut, useAuth } from '@/lib/auth';
import { withNext } from '@/lib/session';

/** Top-bar account menu: who is signed in, account, password, switch restaurant / platform, log out. */
export function UserMenu({
  roleLabel,
  inRestaurant,
}: {
  roleLabel: string;
  inRestaurant: boolean;
}) {
  const { user } = useAuth();
  const pathname = usePathname();
  if (!user) return null;

  const places = user.memberships.length + (user.platformRole ? 1 : 0);
  const items: MenuItem[] = [
    { label: 'Your account', href: '/account', icon: <UserRound /> },
    { label: 'Change password', href: withNext('/change-password', pathname), icon: <KeyRound /> },
  ];
  if (inRestaurant && user.platformRole) {
    items.push({ label: 'Platform dashboard', href: '/dashboard', icon: <LayoutDashboard /> });
  }
  if (places > 1) {
    items.push({
      label: 'Switch restaurant',
      href: '/select-restaurant',
      icon: <ArrowLeftRight />,
    });
  }
  items.push({ label: 'Log out', onSelect: () => void signOut(), icon: <LogOut />, danger: true });

  return (
    <Menu
      label="Account menu"
      triggerProps={{ className: 'h-10 gap-2 px-1.5 sm:pr-2.5' }}
      trigger={
        <>
          <Avatar name={user.name} size="sm" />
          <span className="hidden max-w-40 truncate text-sm font-medium text-ink md:inline">
            {user.name}
          </span>
          <ChevronDown className="hidden text-muted md:inline" aria-hidden />
        </>
      }
      header={
        <>
          <p className="truncate text-sm font-medium text-ink">{user.name}</p>
          <p className="truncate text-xs text-muted">{user.email}</p>
          <p className="mt-1 text-xs font-medium text-brand-800 dark:text-brand-300">{roleLabel}</p>
        </>
      }
      items={items}
    />
  );
}
