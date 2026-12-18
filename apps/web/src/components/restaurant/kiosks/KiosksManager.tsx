'use client';

import { useEffect, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Copy, KeyRound, MoreHorizontal, Pencil, Plus, Tablet, Trash2, Unplug } from 'lucide-react';
import Link from 'next/link';
import {
  KIOSK_MAX_PER_RESTAURANT,
  PAIRING_CODE_LENGTH,
  type KioskDto,
  type KioskPairingDto,
  type RestaurantDetailDto,
} from '@scanzaa/shared';
import { PageHeader } from '@/components/dashboard/ComingSoon';
import { Badge, type BadgeTone } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { useConfirm } from '@/components/ui/ConfirmDialog';
import { EmptyState } from '@/components/ui/EmptyState';
import { Input } from '@/components/ui/Input';
import { Menu, type MenuItem } from '@/components/ui/Menu';
import { Modal } from '@/components/ui/Modal';
import { Skeleton } from '@/components/ui/Skeleton';
import { apiDelete, apiGet, apiPatch, apiPost, getErrorMessage } from '@/lib/api';
import { formatRelative } from '@/lib/format';
import { toast } from '@/lib/toast';

const kiosksKey = (rid: string) => ['r', rid, 'kiosks'] as const;

const STATUS: Record<string, { label: string; tone: BadgeTone }> = {
  ONLINE: { label: 'Online', tone: 'success' },
  OFFLINE: { label: 'Not seen lately', tone: 'warning' },
  WAITING: { label: 'Waiting for the code', tone: 'info' },
  NOT_CONNECTED: { label: 'Not connected', tone: 'neutral' },
};
const statusKey = (k: KioskDto) =>
  k.status === 'PAIRED' ? (k.isOnline ? 'ONLINE' : 'OFFLINE') : k.status;

/** "123 456" so it is easy to read across a counter. */
const groupCode = (code: string) =>
  `${code.slice(0, PAIRING_CODE_LENGTH / 2)} ${code.slice(PAIRING_CODE_LENGTH / 2)}`;

/** /r/[restaurantId]/kiosks — add self-order screens and pair them with a code (SCANZAA.md Prompt 26). */
export function KiosksManager({ restaurantId }: { restaurantId: string }) {
  const qc = useQueryClient();
  const confirm = useConfirm();
  const base = `/restaurants/${restaurantId}`;
  const [adding, setAdding] = useState(false);
  const [renaming, setRenaming] = useState<KioskDto | null>(null);
  const [pairing, setPairing] = useState<KioskPairingDto | null>(null);

  const restaurant = useQuery({
    queryKey: ['r', restaurantId, 'detail'],
    queryFn: () => apiGet<RestaurantDetailDto>(base),
    staleTime: 5 * 60_000,
  });
  const kiosks = useQuery({
    queryKey: kiosksKey(restaurantId),
    queryFn: () => apiGet<KioskDto[]>(`${base}/kiosks`),
    // "Online" is a last-seen check: keep it fresh while the page is open.
    refetchInterval: 20_000,
  });
  const refresh = () => void qc.invalidateQueries({ queryKey: kiosksKey(restaurantId) });

  const create = useMutation({
    mutationFn: (name: string) => apiPost<KioskPairingDto>(`${base}/kiosks`, { name }),
    onSuccess: (p) => {
      setAdding(false);
      setPairing(p);
      refresh();
    },
    onError: (e) => toast.error(getErrorMessage(e)),
  });
  const rename = useMutation({
    mutationFn: (v: { id: string; name: string }) =>
      apiPatch<KioskDto>(`${base}/kiosks/${v.id}`, { name: v.name }),
    onSuccess: () => {
      setRenaming(null);
      toast.success('Renamed');
      refresh();
    },
    onError: (e) => toast.error(getErrorMessage(e)),
  });
  const newCode = useMutation({
    mutationFn: (id: string) => apiPost<KioskPairingDto>(`${base}/kiosks/${id}/pairing-code`),
    onSuccess: (p) => {
      setPairing(p);
      refresh();
    },
    onError: (e) => toast.error(getErrorMessage(e)),
  });
  const disconnect = useMutation({
    mutationFn: (id: string) => apiPost<KioskDto>(`${base}/kiosks/${id}/disconnect`),
    onSuccess: () => {
      toast.success('Disconnected. That screen will ask for a new code.');
      refresh();
    },
    onError: (e) => toast.error(getErrorMessage(e)),
  });
  const remove = useMutation({
    mutationFn: (id: string) => apiDelete(`${base}/kiosks/${id}`),
    onSuccess: () => {
      toast.success('Kiosk removed');
      refresh();
    },
    onError: (e) => toast.error(getErrorMessage(e)),
  });

  const list = kiosks.data ?? [];
  const off = restaurant.data && !restaurant.data.kioskOrdering;
  const siteUrl = restaurant.data?.siteUrl;
  const kioskUrl = siteUrl ? `${siteUrl.replace(/\/$/, '')}/kiosk` : null;

  async function onDisconnect(k: KioskDto) {
    const yes = await confirm({
      title: `Disconnect ${k.name}?`,
      description:
        'The screen stops taking orders straight away and asks for a new code. Orders it already placed stay.',
      confirmLabel: 'Disconnect',
      danger: true,
    });
    if (yes) disconnect.mutate(k.id);
  }
  async function onDelete(k: KioskDto) {
    const yes = await confirm({
      title: `Remove ${k.name}?`,
      description: 'The screen is disconnected and removed from this list. Its past orders stay.',
      confirmLabel: 'Remove',
      danger: true,
    });
    if (yes) remove.mutate(k.id);
  }

  return (
    <>
      <PageHeader
        title="Kiosks"
        description="Self-order screens for guests. Add one here, then type its code on the screen."
        actions={
          <Button
            onClick={() => setAdding(true)}
            disabled={!!off || list.length >= KIOSK_MAX_PER_RESTAURANT}
          >
            <Plus aria-hidden /> Add kiosk
          </Button>
        }
      />

      {off && (
        <div
          role="status"
          className="mb-6 rounded-2xl border border-amber-300 bg-amber-50 px-4 py-3 text-sm text-amber-950 dark:border-amber-500/40 dark:bg-amber-500/15 dark:text-amber-200"
        >
          <strong className="font-semibold">Kiosk ordering is switched off.</strong> Turn it on in{' '}
          <Link className="font-medium underline" href={`/r/${restaurantId}/settings`}>
            Settings
          </Link>{' '}
          (the Owner can do this) to add kiosks and take orders from them.
        </div>
      )}

      {kioskUrl && !off && (
        <p className="mb-6 text-sm text-muted">
          On the kiosk screen open <strong className="font-semibold text-ink">{kioskUrl}</strong>{' '}
          and type the code shown here.{' '}
          <button
            type="button"
            className="inline-flex items-center gap-1 font-medium text-brand-700 underline underline-offset-2 dark:text-brand-300"
            onClick={() => {
              void navigator.clipboard
                ?.writeText(kioskUrl)
                .then(() => toast.success('Link copied'));
            }}
          >
            <Copy className="size-3.5" aria-hidden /> Copy link
          </button>
        </p>
      )}

      {kiosks.isPending ? (
        <div className="grid gap-4 md:grid-cols-2">
          <Skeleton className="h-28" />
          <Skeleton className="h-28" />
        </div>
      ) : kiosks.isError ? (
        <EmptyState
          title="We couldn’t load the kiosks"
          description={getErrorMessage(kiosks.error)}
          action={<Button onClick={() => void kiosks.refetch()}>Try again</Button>}
        />
      ) : list.length === 0 ? (
        <EmptyState
          icon={<Tablet className="size-6" aria-hidden />}
          title="No kiosks yet"
          description="A kiosk is a tablet or touch screen where guests pick their food and get an order number."
          action={
            !off ? (
              <Button onClick={() => setAdding(true)}>
                <Plus aria-hidden /> Add your first kiosk
              </Button>
            ) : undefined
          }
        />
      ) : (
        <ul className="grid gap-4 md:grid-cols-2">
          {list.map((k) => {
            const s = STATUS[statusKey(k)]!;
            const items: MenuItem[] = [
              {
                label: 'Rename',
                icon: <Pencil className="size-4" />,
                onSelect: () => setRenaming(k),
              },
              {
                label:
                  k.status === 'PAIRED' ? 'New code (move to another screen)' : 'Show a new code',
                icon: <KeyRound className="size-4" />,
                onSelect: () => newCode.mutate(k.id),
              },
              ...(k.status === 'PAIRED' || k.status === 'WAITING'
                ? [
                    {
                      label: 'Disconnect',
                      icon: <Unplug className="size-4" />,
                      onSelect: () => void onDisconnect(k),
                    } satisfies MenuItem,
                  ]
                : []),
              {
                label: 'Remove',
                icon: <Trash2 className="size-4" />,
                danger: true,
                onSelect: () => void onDelete(k),
              },
            ];
            return (
              <li key={k.id} className="rounded-2xl border border-line bg-card p-5">
                <div className="flex items-start justify-between gap-3">
                  <div className="flex min-w-0 items-center gap-3">
                    <span className="grid size-11 shrink-0 place-items-center rounded-xl bg-brand-50 text-brand-700 dark:bg-brand-950 dark:text-brand-300">
                      <Tablet className="size-5" aria-hidden />
                    </span>
                    <div className="min-w-0">
                      <h2 className="truncate font-semibold text-ink">{k.name}</h2>
                      <Badge tone={s.tone}>{s.label}</Badge>
                    </div>
                  </div>
                  <Menu
                    label={`Actions for ${k.name}`}
                    trigger={<MoreHorizontal aria-hidden />}
                    triggerProps={{ variant: 'ghost', size: 'icon' }}
                    items={items}
                  />
                </div>
                <p className="mt-4 text-sm text-muted">
                  <KioskLine k={k} />
                </p>
                {k.status !== 'PAIRED' && (
                  <Button
                    className="mt-4"
                    variant="secondary"
                    size="sm"
                    loading={newCode.isPending && newCode.variables === k.id}
                    onClick={() => newCode.mutate(k.id)}
                  >
                    <KeyRound aria-hidden />{' '}
                    {k.status === 'WAITING' ? 'Show a new code' : 'Pair it again'}
                  </Button>
                )}
              </li>
            );
          })}
        </ul>
      )}

      <NameModal
        open={adding}
        title="Add a kiosk"
        confirmLabel="Add and show the code"
        initial=""
        busy={create.isPending}
        onClose={() => setAdding(false)}
        onSubmit={(name) => create.mutate(name)}
      />
      <NameModal
        open={!!renaming}
        title="Rename kiosk"
        confirmLabel="Save"
        initial={renaming?.name ?? ''}
        busy={rename.isPending}
        onClose={() => setRenaming(null)}
        onSubmit={(name) => renaming && rename.mutate({ id: renaming.id, name })}
      />
      <PairingModal pairing={pairing} kioskUrl={kioskUrl} onClose={() => setPairing(null)} />
    </>
  );
}

function KioskLine({ k }: { k: KioskDto }) {
  if (k.status === 'PAIRED') {
    return k.lastSeenAt
      ? `Last seen ${formatRelative(k.lastSeenAt)}`
      : `Connected ${k.pairedAt ? formatRelative(k.pairedAt) : ''}`;
  }
  if (k.status === 'WAITING') return 'A code is waiting. Type it on the screen before it runs out.';
  return k.pairedAt
    ? 'Disconnected. Make a new code to use it again.'
    : 'Not paired with a screen yet.';
}

function NameModal({
  open,
  title,
  confirmLabel,
  initial,
  busy,
  onClose,
  onSubmit,
}: {
  open: boolean;
  title: string;
  confirmLabel: string;
  initial: string;
  busy: boolean;
  onClose: () => void;
  onSubmit: (name: string) => void;
}) {
  const [name, setName] = useState(initial);
  useEffect(() => {
    if (open) setName(initial);
  }, [open, initial]);
  const trimmed = name.trim();
  const problem = trimmed.length > 0 && trimmed.length < 2 ? 'At least 2 characters' : undefined;
  return (
    <Modal
      open={open}
      onClose={onClose}
      title={title}
      size="sm"
      footer={
        <>
          <Button variant="outline" onClick={onClose}>
            Cancel
          </Button>
          <Button loading={busy} disabled={trimmed.length < 2} onClick={() => onSubmit(trimmed)}>
            {confirmLabel}
          </Button>
        </>
      }
    >
      <form
        onSubmit={(e) => {
          e.preventDefault();
          if (trimmed.length >= 2 && !busy) onSubmit(trimmed);
        }}
      >
        <Input
          label="Name"
          hint="So staff can tell the screens apart, e.g. “Front counter”."
          value={name}
          maxLength={40}
          autoFocus
          error={problem}
          onChange={(e) => setName(e.target.value)}
        />
      </form>
    </Modal>
  );
}

function PairingModal({
  pairing,
  kioskUrl,
  onClose,
}: {
  pairing: KioskPairingDto | null;
  kioskUrl: string | null;
  onClose: () => void;
}) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    if (!pairing) return;
    setNow(Date.now());
    const t = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(t);
  }, [pairing]);
  const left = pairing
    ? Math.max(0, Math.round((new Date(pairing.expiresAt).getTime() - now) / 1000))
    : 0;
  const mm = Math.floor(left / 60);
  const ss = String(left % 60).padStart(2, '0');
  return (
    <Modal
      open={!!pairing}
      onClose={onClose}
      title={pairing ? `Pair “${pairing.kiosk.name}”` : 'Pair'}
      description="Type this code on the kiosk screen. It works once."
      size="sm"
      footer={<Button onClick={onClose}>Done</Button>}
    >
      {pairing && (
        <div className="text-center">
          <p
            className="font-display text-6xl tracking-[0.15em] text-ink tabular-nums"
            aria-label={`Code ${pairing.pairingCode.split('').join(' ')}`}
          >
            {groupCode(pairing.pairingCode)}
          </p>
          <p
            className={
              left === 0 ? 'mt-2 text-sm font-medium text-danger' : 'mt-2 text-sm text-muted'
            }
          >
            {left === 0
              ? 'This code has run out. Close this and make a new one.'
              : `Runs out in ${mm}:${ss}`}
          </p>
          {kioskUrl && (
            <p className="mt-5 text-sm text-muted">
              On the screen open <strong className="font-semibold text-ink">{kioskUrl}</strong>
            </p>
          )}
          <p className="mt-2 text-xs text-muted">
            The code is shown only here. If you close this, make a new one.
          </p>
        </div>
      )}
    </Modal>
  );
}
