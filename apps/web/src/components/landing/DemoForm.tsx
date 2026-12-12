'use client';

import { useRef, useState } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { ArrowRight, CircleCheckBig } from 'lucide-react';
import { emailSchema, publicLeadSchema } from '@scanzaa/shared';
import { Button } from '@/components/ui/Button';
import { Input } from '@/components/ui/Input';
import { Textarea } from '@/components/ui/Textarea';
import { apiPost } from '@/lib/api';
import { toast } from '@/lib/toast';

const shape = publicLeadSchema.shape;
const schema = z.object({
  contactName: shape.contactName,
  restaurantName: shape.restaurantName,
  phone: shape.phone,
  city: z.string().trim().max(80),
  email: z.union([z.literal(''), emailSchema]),
  message: z.string().trim().max(1000, 'Keep it under 1000 characters'),
  /** Honeypot: hidden from people, often filled in by bots. */
  website: z.string().max(200),
});
type Values = z.infer<typeof schema>;

/** "Get a demo": saved as a NEW lead for the sales team (POST /public/leads). */
export function DemoForm() {
  const openedAt = useRef(Date.now());
  const [sentTo, setSentTo] = useState<{ name: string; phone: string } | null>(null);
  const {
    register,
    handleSubmit,
    reset,
    formState: { errors, isSubmitting },
  } = useForm<Values>({
    resolver: zodResolver(schema),
    defaultValues: {
      contactName: '',
      restaurantName: '',
      phone: '',
      city: '',
      email: '',
      message: '',
      website: '',
    },
  });

  const onSubmit = handleSubmit(async (v) => {
    try {
      await toast.promise(
        apiPost('/public/leads', { ...v, formMs: Date.now() - openedAt.current }),
        {
          loading: 'Sending your request…',
          success: 'Thanks! We will call you soon.',
        },
      );
      setSentTo({ name: v.contactName.split(' ')[0] ?? v.contactName, phone: v.phone });
      reset();
    } catch {
      // the toast already showed the reason
    }
  });

  if (sentTo) {
    return (
      <div
        className="flex min-h-[26rem] flex-col items-center justify-center text-center"
        role="status"
      >
        <span className="flex size-16 items-center justify-center rounded-full bg-brand-500 text-brand-950">
          <CircleCheckBig className="size-8" aria-hidden />
        </span>
        <h3 className="mt-6 text-4xl font-extrabold text-ink">Thank you, {sentTo.name}!</h3>
        <p className="mt-2 max-w-sm text-muted">
          Someone from the Scanzaa team will call you on {sentTo.phone} to set up your demo.
        </p>
        <Button variant="outline" className="mt-8 rounded-full" onClick={() => setSentTo(null)}>
          Send another request
        </Button>
      </div>
    );
  }

  return (
    <form onSubmit={onSubmit} noValidate className="grid gap-4 sm:grid-cols-2">
      <Input
        label="Your name"
        autoComplete="name"
        required
        error={errors.contactName?.message}
        {...register('contactName')}
      />
      <Input
        label="Restaurant name"
        autoComplete="organization"
        required
        error={errors.restaurantName?.message}
        {...register('restaurantName')}
      />
      <Input
        label="Phone"
        type="tel"
        inputMode="tel"
        autoComplete="tel"
        required
        error={errors.phone?.message}
        {...register('phone')}
      />
      <Input
        label="City"
        autoComplete="address-level2"
        error={errors.city?.message}
        {...register('city')}
      />
      <Input
        label="Email"
        type="email"
        autoComplete="email"
        hint="Optional"
        wrapperClassName="sm:col-span-2"
        error={errors.email?.message}
        {...register('email')}
      />
      <Textarea
        label="Anything we should know?"
        rows={3}
        hint="Optional: tables, floors, how you take orders today."
        wrapperClassName="sm:col-span-2"
        error={errors.message?.message}
        {...register('message')}
      />
      {/* Honeypot: off-screen and skipped by keyboard and screen readers. */}
      <div aria-hidden className="absolute -left-[9999px] size-px overflow-hidden">
        <label>
          Website
          <input type="text" tabIndex={-1} autoComplete="off" {...register('website')} />
        </label>
      </div>
      <div className="flex flex-col gap-3 sm:col-span-2 sm:flex-row sm:items-center sm:justify-between">
        <p className="text-xs text-muted">
          We only use these details to contact you about Scanzaa.
        </p>
        <Button type="submit" size="lg" loading={isSubmitting} className="rounded-full">
          Request a demo <ArrowRight aria-hidden />
        </Button>
      </div>
    </form>
  );
}
