'use client';

import { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { Loader2, QrCode } from 'lucide-react';
import type { PublicTableDto } from '@scanzaa/shared';
import { ApiError, apiGet } from '@/lib/api';
import { clearTable, saveTable } from './store';
import { TableChip } from './TableBits';

type State =
  | { kind: 'loading' }
  | { kind: 'ready'; label: string }
  | { kind: 'error'; title: string; message: string };

/**
 * /t/{qrToken}: resolve the table (the API opens or joins its session), remember it for this tab, then go to the
 * menu. `replace`, so Back doesn't scan again.
 */
export function ScanTable({ slug, qrToken }: { slug: string; qrToken: string }) {
  const router = useRouter();
  const [state, setState] = useState<State>({ kind: 'loading' });
  const started = useRef(false);

  useEffect(() => {
    if (started.current) return; // Strict Mode runs effects twice in dev: scan once.
    started.current = true;
    apiGet<PublicTableDto>(`/public/tables/${encodeURIComponent(qrToken)}`)
      .then((res) => {
        if (res.restaurant.slug !== slug) {
          setState({
            kind: 'error',
            title: 'Wrong restaurant',
            message: 'This QR code belongs to a different restaurant.',
          });
          return;
        }
        saveTable(slug, {
          qrToken,
          tableLabel: res.table.label,
          sessionId: res.openSessionId,
        });
        setState({ kind: 'ready', label: res.table.label });
        router.replace('/menu');
      })
      .catch((err: unknown) => {
        const status = err instanceof ApiError ? err.status : 0;
        // A dead code must not leave this tab ordering for a table scanned earlier.
        if (status === 404 || status === 409) clearTable(slug);
        setState({
          kind: 'error',
          title:
            status === 404 || status === 409 ? 'This QR code isn’t active' : 'Something went wrong',
          message:
            status === 404 || status === 409
              ? 'Please ask a member of staff for help. You can still look at the menu.'
              : status === 429
                ? 'Too many tries. Please wait a minute and scan again.'
                : 'Check your connection and scan the code again.',
        });
      });
  }, [qrToken, slug, router]);

  return (
    <div className="mx-auto flex min-h-[60dvh] max-w-md flex-col items-center justify-center px-6 py-12 text-center">
      {state.kind === 'error' ? (
        <>
          <QrCode className="size-10 text-(--t-muted)" aria-hidden />
          <h1 className="mt-4 font-(family-name:--t-font-heading) text-2xl font-bold">
            {state.title}
          </h1>
          <p className="mt-2 text-(--t-muted)">{state.message}</p>
          <Link href="/menu" className="t-btn btn-shine mt-6 h-10 px-4 text-sm">
            See the menu
          </Link>
        </>
      ) : (
        <>
          {state.kind === 'ready' ? (
            <TableChip label={state.label} className="h-10 px-4 text-base" />
          ) : (
            <Loader2
              className="size-8 animate-spin text-(--t-primary-text) motion-reduce:animate-none"
              aria-hidden
            />
          )}
          <p className="mt-4 text-(--t-muted)" role="status">
            {state.kind === 'ready' ? 'Opening the menu…' : 'Finding your table…'}
          </p>
        </>
      )}
    </div>
  );
}
