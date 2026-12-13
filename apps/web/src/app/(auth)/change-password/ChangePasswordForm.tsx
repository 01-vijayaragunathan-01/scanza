'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { changePasswordSchema, type ChangePasswordInput } from '@scanzaa/shared';
import { PasswordInput } from '@/components/auth/PasswordInput';
import { Button } from '@/components/ui/Button';
import { ApiError, apiPost } from '@/lib/api';
import { toast } from '@/lib/toast';

/** The shared API schema (Rule 8) plus a "type it again" field that never leaves the browser. */
const formSchema = z
  .object({ currentPassword: z.string(), newPassword: z.string(), confirmPassword: z.string() })
  .superRefine((values, ctx) => {
    const parsed = changePasswordSchema.safeParse(values);
    if (!parsed.success) {
      for (const issue of parsed.error.issues) {
        ctx.addIssue({ code: 'custom', path: issue.path, message: issue.message });
      }
    }
    if (values.confirmPassword !== values.newPassword) {
      ctx.addIssue({ code: 'custom', path: ['confirmPassword'], message: 'Passwords don’t match' });
    }
  });
type FormValues = z.infer<typeof formSchema>;

export function ChangePasswordForm({ done, forced }: { done: string; forced: boolean }) {
  const router = useRouter();
  const {
    register,
    handleSubmit,
    setError,
    formState: { errors, isSubmitting },
  } = useForm<FormValues>({
    resolver: zodResolver(formSchema),
    defaultValues: { currentPassword: '', newPassword: '', confirmPassword: '' },
  });

  const onSubmit = handleSubmit(async ({ currentPassword, newPassword }) => {
    const body: ChangePasswordInput = { currentPassword, newPassword };
    try {
      // The API sets fresh cookies and ends this account's other sessions.
      await apiPost('/auth/change-password', body);
      toast.success('Password changed');
      router.replace(done); // fetches the next page fresh; no second refresh() render needed
    } catch (err) {
      if (err instanceof ApiError && err.code === 'INVALID_CREDENTIALS') {
        setError('currentPassword', { message: err.message }, { shouldFocus: true });
      }
      toast.error(err);
    }
  });

  return (
    <form onSubmit={onSubmit} noValidate className="flex flex-col gap-4">
      <PasswordInput
        label={forced ? 'Temporary password' : 'Current password'}
        autoComplete="current-password"
        autoFocus
        error={errors.currentPassword?.message}
        {...register('currentPassword')}
      />
      <PasswordInput
        label="New password"
        autoComplete="new-password"
        hint="At least 8 characters."
        error={errors.newPassword?.message}
        {...register('newPassword')}
      />
      <PasswordInput
        label="Confirm new password"
        autoComplete="new-password"
        error={errors.confirmPassword?.message}
        {...register('confirmPassword')}
      />
      <div className="mt-2 flex flex-col-reverse gap-3 sm:flex-row sm:justify-end">
        {!forced && (
          <Button asChild variant="ghost">
            <Link href={done}>Cancel</Link>
          </Button>
        )}
        <Button type="submit" loading={isSubmitting} className="sm:min-w-40">
          {forced ? 'Save and continue' : 'Change password'}
        </Button>
      </div>
    </form>
  );
}
