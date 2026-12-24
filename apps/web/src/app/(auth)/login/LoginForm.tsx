'use client';

import { useRouter } from 'next/navigation';
import { startTopLoader } from '@/components/ui/TopLoader';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { Mail } from 'lucide-react';
import { loginSchema, type AuthMe, type LoginInput } from '@scanzaa/shared';
import { PasswordInput } from '@/components/auth/PasswordInput';
import { Button } from '@/components/ui/Button';
import { Input } from '@/components/ui/Input';
import { apiPost } from '@/lib/api';
import { afterLoginPath } from '@/lib/session';
import { toast } from '@/lib/toast';

/** `restaurant`: the slug of the restaurant website this form is on (staff sign-in). */
export function LoginForm({ next, restaurant }: { next?: string; restaurant?: string }) {
  const router = useRouter();
  const {
    register,
    handleSubmit,
    setFocus,
    resetField,
    formState: { errors, isSubmitting },
  } = useForm<LoginInput>({
    resolver: zodResolver(loginSchema),
    defaultValues: { email: '', password: '' },
  });

  const onSubmit = handleSubmit(async (values) => {
    try {
      const me = await apiPost<AuthMe>(
        '/auth/login',
        { ...values, ...(restaurant ? { restaurant } : {}) },
        { skipAuthRedirect: true },
      );
      toast.success(`Welcome, ${me.name.split(' ')[0] ?? me.name}`);
      // replace() already fetches the signed-in page fresh (dynamic pages aren't kept in the router cache);
      // an extra refresh() rendered the whole dashboard a second time.
      startTopLoader();
      router.replace(afterLoginPath(me, next));
    } catch (err) {
      toast.error(err);
      resetField('password');
      setFocus('password');
    }
  });

  return (
    <form onSubmit={onSubmit} noValidate className="flex flex-col gap-4">
      <Input
        label="Email"
        type="email"
        autoComplete="username"
        inputMode="email"
        autoFocus
        leading={<Mail />}
        error={errors.email?.message}
        {...register('email')}
      />
      <PasswordInput
        label="Password"
        autoComplete="current-password"
        error={errors.password?.message}
        {...register('password')}
      />
      <Button type="submit" size="lg" loading={isSubmitting} className="mt-2 w-full">
        Log in
      </Button>
    </form>
  );
}
