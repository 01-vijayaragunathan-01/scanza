'use client';

import { useMemo, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { BadgePercent, Pencil, Plus, Trash2 } from 'lucide-react';
import {
  istClock,
  isOfferLive,
  OFFER_KIND_LABEL,
  offerLabel,
  WEEKDAYS,
  type DishDto,
  type MenuCategoryDto,
  type OfferDto,
} from '@scanzaa/shared';
import { PageHeader } from '@/components/dashboard/ComingSoon';
import { Badge, type BadgeTone } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { useConfirm } from '@/components/ui/ConfirmDialog';
import { EmptyState } from '@/components/ui/EmptyState';
import { Skeleton } from '@/components/ui/Skeleton';
import { Switch } from '@/components/ui/Switch';
import { apiDelete, apiGet, apiPatch, getErrorMessage } from '@/lib/api';
import { toast } from '@/lib/toast';
import { fetchAll } from '../live/useLiveOrders';
import { OfferForm } from './OfferForm';

export const offersKey = (rid: string) => ['r', rid, 'offers'] as const;

type Status = { label: string; tone: BadgeTone };
/** Paused, ended, waiting for its dates, outside its days / hours, or running right now. */
function statusOf(o: OfferDto, now: Date): Status {
  const today = istClock(now).ymd;
  if (!o.isActive) return { label: 'Paused', tone: 'neutral' };
  if (o.endsOn && today > o.endsOn) return { label: 'Ended', tone: 'neutral' };
  if (o.startsOn && today < o.startsOn) return { label: 'Starts later', tone: 'info' };
  return isOfferLive(o, now)
    ? { label: 'Running now', tone: 'success' }
    : { label: 'Not at this hour', tone: 'warning' };
}

/** "Mon–Fri · 15:00–18:00 · 1 Jan – 31 Jan", or "Every day". */
function whenText(o: OfferDto) {
  const parts: string[] = [];
  parts.push(
    o.days.length === 0 || o.days.length === 7
      ? 'Every day'
      : o.days.map((d) => WEEKDAYS[d]).join(', '),
  );
  if (o.startTime && o.endTime) parts.push(`${o.startTime}–${o.endTime}`);
  if (o.startsOn || o.endsOn) {
    parts.push(`${o.startsOn ?? 'now'} → ${o.endsOn ?? 'no end'}`);
  }
  return parts.join(' · ');
}

/** /r/[restaurantId]/offers — price cuts, buy X get Y free, bill discounts (SCANZAA.md Prompt 31). */
export function OffersManager({ restaurantId }: { restaurantId: string }) {
  const qc = useQueryClient();
  const confirm = useConfirm();
  const base = `/restaurants/${restaurantId}`;
  const [editing, setEditing] = useState<OfferDto | null | undefined>(undefined);

  const offers = useQuery({
    queryKey: offersKey(restaurantId),
    queryFn: () => apiGet<OfferDto[]>(`${base}/offers`),
  });
  const categories = useQuery({
    queryKey: ['r', restaurantId, 'menu', 'categories'],
    queryFn: () => apiGet<MenuCategoryDto[]>(`${base}/categories`),
    staleTime: 60_000,
  });
  const dishes = useQuery({
    queryKey: ['r', restaurantId, 'offers', 'dishes'],
    queryFn: () => fetchAll<DishDto>(`${base}/dishes`),
    staleTime: 60_000,
  });
  const names = useMemo(() => {
    const m = new Map<string, string>();
    for (const c of categories.data ?? []) m.set(c.id, c.name);
    for (const d of dishes.data ?? []) m.set(d.id, d.name);
    return m;
  }, [categories.data, dishes.data]);
  const refresh = () => void qc.invalidateQueries({ queryKey: offersKey(restaurantId) });

  const toggle = useMutation({
    mutationFn: (o: OfferDto) =>
      apiPatch<OfferDto>(`${base}/offers/${o.id}`, { isActive: !o.isActive }),
    onSuccess: (o) => {
      toast.success(o.isActive ? `${o.name} is on` : `${o.name} is paused`);
      refresh();
    },
    onError: (e) => toast.error(getErrorMessage(e)),
  });
  const remove = useMutation({
    mutationFn: (o: OfferDto) => apiDelete(`${base}/offers/${o.id}`),
    onSuccess: () => {
      toast.success('Offer deleted');
      refresh();
    },
    onError: (e) => toast.error(getErrorMessage(e)),
  });

  const now = new Date();
  const list = offers.data ?? [];
  return (
    <>
      <PageHeader
        title="Offers"
        description="Price cuts, buy-one-get-one and bill discounts. Applied automatically to orders, the kiosk and bills."
        actions={
          <Button leftIcon={<Plus />} onClick={() => setEditing(null)}>
            New offer
          </Button>
        }
      />
      {offers.isPending ? (
        <div className="grid gap-4 md:grid-cols-2">
          <Skeleton className="h-36" />
          <Skeleton className="h-36" />
        </div>
      ) : offers.isError ? (
        <EmptyState
          title="We couldn’t load the offers"
          description={getErrorMessage(offers.error)}
          action={<Button onClick={() => void offers.refetch()}>Try again</Button>}
        />
      ) : list.length === 0 ? (
        <EmptyState
          icon={<BadgePercent className="size-6" aria-hidden />}
          title="No offers yet"
          description="For example: Biryani ₹249 → ₹199, buy 2 parotta get 1 free, or 10% off bills above ₹500. Combos are made as dishes in Menu."
          action={
            <Button leftIcon={<Plus />} onClick={() => setEditing(null)}>
              Create the first offer
            </Button>
          }
        />
      ) : (
        <ul className="grid gap-4 md:grid-cols-2">
          {list.map((o) => {
            const s = statusOf(o, now);
            const targets = [...o.categoryIds, ...o.dishIds].map((id) => names.get(id) ?? '…');
            return (
              <li
                key={o.id}
                className="flex flex-col gap-3 rounded-2xl border border-line bg-card p-5"
              >
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <h2 className="truncate font-semibold text-ink">{o.name}</h2>
                    <p className="text-sm text-muted">{OFFER_KIND_LABEL[o.kind]}</p>
                  </div>
                  <Badge tone={s.tone}>{s.label}</Badge>
                </div>
                <p className="font-heading text-2xl text-ink">{offerLabel(o)}</p>
                {targets.length > 0 && (
                  <p className="text-sm text-ink/80">
                    <span className="text-muted">On: </span>
                    {targets.join(', ')}
                  </p>
                )}
                <p className="text-sm text-muted">{whenText(o)}</p>
                <div className="mt-auto flex flex-wrap items-center justify-between gap-2 border-t border-line pt-3">
                  <Switch
                    size="sm"
                    checked={o.isActive}
                    disabled={toggle.isPending}
                    onCheckedChange={() => toggle.mutate(o)}
                    label={o.isActive ? 'On' : 'Paused'}
                  />
                  <div className="flex gap-1">
                    <Button
                      variant="ghost"
                      size="sm"
                      leftIcon={<Pencil />}
                      onClick={() => setEditing(o)}
                    >
                      Edit
                    </Button>
                    <Button
                      variant="ghost"
                      size="sm"
                      className="text-danger"
                      leftIcon={<Trash2 />}
                      onClick={async () => {
                        const yes = await confirm({
                          title: `Delete ${o.name}?`,
                          description:
                            'It stops at once. Orders and bills that already got it keep their prices.',
                          confirmLabel: 'Delete offer',
                          danger: true,
                        });
                        if (yes) remove.mutate(o);
                      }}
                    >
                      Delete
                    </Button>
                  </div>
                </div>
              </li>
            );
          })}
        </ul>
      )}
      <OfferForm
        open={editing !== undefined}
        offer={editing ?? null}
        restaurantId={restaurantId}
        categories={(categories.data ?? []).filter((c) => c.isActive)}
        dishes={dishes.data ?? []}
        onClose={() => setEditing(undefined)}
        onSaved={() => {
          setEditing(undefined);
          refresh();
        }}
      />
    </>
  );
}
