'use client';

import { useState } from 'react';
import { LogOut } from 'lucide-react';
import { Button, type ButtonProps } from '@/components/ui/Button';
import { signOut } from '@/lib/auth';

/** "Log out" for pages outside the dashboard shell (picker, account). */
export function SignOutButton({ variant = 'outline', ...rest }: Omit<ButtonProps, 'onClick'>) {
  const [busy, setBusy] = useState(false);
  return (
    <Button
      variant={variant}
      leftIcon={<LogOut />}
      loading={busy}
      onClick={() => {
        setBusy(true);
        void signOut();
      }}
      {...rest}
    >
      Log out
    </Button>
  );
}
