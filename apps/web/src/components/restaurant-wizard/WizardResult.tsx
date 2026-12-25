'use client';

import { useState } from 'react';
import Link from 'next/link';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { CheckCircle2, ExternalLink, LayoutDashboard, QrCode, Rocket } from 'lucide-react';
import { Permission, type CreateRestaurantResult } from '@scanzaa/shared';
import { CopyField } from '@/components/platform/CopyField';
import { staffLoginUrl } from '@/lib/env';
import { Button } from '@/components/ui/Button';
import { apiPatch } from '@/lib/api';
import { usePermission } from '@/lib/auth';
import { toast } from '@/lib/toast';

/** After "Save as draft" / "Publish": the owner's sign-in details (shown once) and where the site lives. */
export function WizardResult({
  result,
  uploadFailed,
  onAddAnother,
}: {
  result: CreateRestaurantResult;
  uploadFailed: string[];
  onAddAnother: () => void;
}) {
  const r = result.restaurant;
  const qc = useQueryClient();
  // Publishing a draft is PATCH /status (restaurant.suspend): the Scanzaa team, not owners.
  const canPublish = usePermission(Permission.RESTAURANT_SUSPEND);
  const [published, setPublished] = useState(false);
  const live = r.status === 'ACTIVE' || published;
  const publish = useMutation({
    mutationFn: () => apiPatch(`/restaurants/${r.id}/status`, { status: 'ACTIVE' }),
    onSuccess: () => {
      setPublished(true);
      toast.success(`${r.name} is live`);
      void qc.invalidateQueries({ queryKey: ['platform'] });
      void qc.invalidateQueries({ queryKey: ['restaurants'] });
    },
    onError: (err) => toast.error(err),
  });
  return (
    <section
      aria-labelledby="result-title"
      className="mx-auto max-w-2xl rounded-2xl border border-line bg-card p-6 shadow-card sm:p-8"
    >
      <CheckCircle2 className="size-10 text-green-700 dark:text-green-300" aria-hidden />
      <h2 id="result-title" tabIndex={-1} className="mt-3 font-heading text-2xl font-bold text-ink">
        {live ? `${r.name} is live` : `${r.name} saved as a draft`}
      </h2>
      <p className="mt-1 text-sm text-muted">
        {live
          ? 'Guests can open the site now. Add tables to get QR codes.'
          : canPublish
            ? 'The site opens to guests once you publish it. Until then its address shows “Opening soon”.'
            : 'The site opens to guests once the Scanzaa team publishes it.'}
      </p>

      {uploadFailed.length > 0 && (
        <p
          role="alert"
          className="mt-4 rounded-lg border border-amber-300 bg-amber-50 p-3 text-sm text-amber-950 dark:border-amber-500/40 dark:bg-amber-500/15 dark:text-amber-200"
        >
          The {uploadFailed.join(' and ')} couldn’t be uploaded. Open “Edit theme &amp; details” to
          try again.
        </p>
      )}

      <div className="mt-6 flex flex-col gap-4">
        <CopyField label="Site address" value={r.siteUrl} mono={false} />
        <CopyField label="Owner signs in at" value={staffLoginUrl(r.slug)} mono={false} />
        <CopyField label="Owner email" value={result.owner.email} mono={false} />
        {result.tempPassword ? (
          <>
            <CopyField label="Owner’s temporary password" value={result.tempPassword} />
            <p className="text-sm text-muted">
              Shown only once. Send the three lines above to {result.owner.name}: they sign in on
              the restaurant’s own website (not on Scanzaa) and choose their own password there.
              Lost it? Open the restaurant’s Staff page and use Reset password.
            </p>
          </>
        ) : (
          <p className="rounded-lg bg-surface p-3 text-sm text-ink/80">
            {result.owner.name} already has an account: they sign in on this restaurant’s website
            with their current password.
          </p>
        )}
        {result.staff.map((p) => (
          <div key={p.email} className="flex flex-col gap-2 rounded-xl border border-line p-3">
            <p className="text-sm font-medium text-ink">
              {p.role === 'MANAGER' ? 'Manager' : 'Cashier'}: {p.name}
            </p>
            <CopyField label="Email" value={p.email} mono={false} />
            {p.tempPassword ? (
              <CopyField label="Temporary password (shown once)" value={p.tempPassword} />
            ) : (
              <p className="text-sm text-muted">Existing account: they keep their password.</p>
            )}
          </div>
        ))}
        <p className="flex items-start gap-2 rounded-lg bg-brand-50 p-3 text-sm text-brand-900 dark:bg-brand-500/15 dark:text-brand-200">
          <QrCode className="mt-0.5 size-4 shrink-0" aria-hidden />
          QR codes come later: add tables in the restaurant dashboard (Tables &amp; QR) and download
          the QR sheet there.
        </p>
      </div>

      <div className="mt-8 flex flex-wrap gap-2">
        {live ? (
          <Button asChild leftIcon={<ExternalLink />}>
            <a href={r.siteUrl} target="_blank" rel="noopener noreferrer">
              Open site<span className="sr-only"> (new tab)</span>
            </a>
          </Button>
        ) : (
          canPublish && (
            <Button
              leftIcon={<Rocket />}
              loading={publish.isPending}
              onClick={() => publish.mutate()}
            >
              Publish now
            </Button>
          )
        )}
        <Button asChild variant="outline" leftIcon={<LayoutDashboard />}>
          <Link href={`/r/${r.id}`}>Restaurant dashboard</Link>
        </Button>
        <Button asChild variant="ghost">
          <Link href="/dashboard/restaurants">All restaurants</Link>
        </Button>
        <Button variant="ghost" onClick={onAddAnother}>
          Add another
        </Button>
      </div>
    </section>
  );
}
