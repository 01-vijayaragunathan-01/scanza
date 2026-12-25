'use client';

import { KeyRound } from 'lucide-react';
import { Button } from '@/components/ui/Button';
import { Modal } from '@/components/ui/Modal';
import { CopyField } from './CopyField';

/**
 * Shows a temporary password once (after creating an account or resetting a password). The API never returns it
 * again; the person must change it at their first sign-in.
 */
export function TempPasswordModal({
  open,
  onClose,
  title,
  name,
  email,
  password,
  loginUrl,
}: {
  open: boolean;
  onClose: () => void;
  title: string;
  name: string;
  email: string;
  password: string;
  /** Where they sign in (restaurant staff: their restaurant's website + /staff). */
  loginUrl?: string | undefined;
}) {
  return (
    <Modal
      open={open}
      onClose={onClose}
      title={title}
      description={`Send these to ${name} privately. The password is shown only once.`}
      closeOnBackdrop={false}
      footer={
        <Button onClick={onClose} data-autofocus>
          Done
        </Button>
      }
    >
      <div className="flex flex-col gap-4">
        {loginUrl && <CopyField label="Sign in at" value={loginUrl} mono={false} />}
        <CopyField label="Email" value={email} mono={false} />
        <CopyField label="Temporary password" value={password} />
        <p className="flex items-start gap-2 rounded-lg bg-brand-50 p-3 text-sm text-brand-900 dark:bg-brand-500/15 dark:text-brand-200">
          <KeyRound className="mt-0.5 size-4 shrink-0" aria-hidden />
          They’ll be asked to choose their own password when they first log in. If this one gets
          lost, use Reset password to make a new one.
        </p>
      </div>
    </Modal>
  );
}
