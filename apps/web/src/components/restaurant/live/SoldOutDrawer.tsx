'use client';

import { useMemo, useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import type { DishDto, MenuCategoryDto } from '@scanzaa/shared';
import { Drawer } from '@/components/ui/Drawer';
import { Input } from '@/components/ui/Input';
import { Skeleton } from '@/components/ui/Skeleton';
import { Switch } from '@/components/ui/Switch';
import { apiGet, apiPatch } from '@/lib/api';
import { useSocketEvent } from '@/lib/socket';
import { toast } from '@/lib/toast';
import { fetchAll } from './useLiveOrders';

/** Kitchen / waiter quick sold-out list (dish.availability: owner, manager, chef). */
export function SoldOutDrawer({
  restaurantId,
  open,
  onClose,
}: {
  restaurantId: string;
  open: boolean;
  onClose: () => void;
}) {
  const qc = useQueryClient();
  const key = ['r', restaurantId, 'dishes', 'all'] as const;
  const base = `/restaurants/${restaurantId}`;
  const dishes = useQuery({
    queryKey: key,
    queryFn: () => fetchAll<DishDto>(`${base}/dishes`),
    enabled: open,
  });
  const categories = useQuery({
    queryKey: ['r', restaurantId, 'categories'],
    queryFn: () => apiGet<MenuCategoryDto[]>(`${base}/categories`),
    enabled: open,
  });
  const [search, setSearch] = useState('');

  // Someone else (manager, another kitchen screen) flipped a dish.
  useSocketEvent('dish:availability', (e) => {
    if (e.restaurantId !== restaurantId) return;
    qc.setQueryData<DishDto[]>(key, (old) =>
      old?.map((d) => (d.id === e.dishId ? { ...d, isAvailable: e.isAvailable } : d)),
    );
  });

  const toggle = async (d: DishDto, isAvailable: boolean) => {
    qc.setQueryData<DishDto[]>(key, (old) =>
      old?.map((x) => (x.id === d.id ? { ...x, isAvailable } : x)),
    );
    try {
      await apiPatch(`${base}/dishes/${d.id}/availability`, { isAvailable });
      toast.success(isAvailable ? `${d.name} is back on` : `${d.name} marked sold out`);
    } catch (err) {
      qc.setQueryData<DishDto[]>(key, (old) =>
        old?.map((x) => (x.id === d.id ? { ...x, isAvailable: d.isAvailable } : x)),
      );
      toast.error(err);
    }
  };

  const groups = useMemo(() => {
    const q = search.trim().toLowerCase();
    const list = (dishes.data ?? []).filter((d) => !q || d.name.toLowerCase().includes(q));
    const byCat = new Map<string, DishDto[]>();
    for (const d of list) byCat.set(d.categoryId, [...(byCat.get(d.categoryId) ?? []), d]);
    const cats = [...(categories.data ?? [])].sort((a, b) => a.sortOrder - b.sortOrder);
    return cats
      .filter((c) => byCat.has(c.id))
      .map((c) => ({
        ...c,
        dishes: byCat.get(c.id)!.sort((a, b) => a.sortOrder - b.sortOrder),
      }));
  }, [dishes.data, categories.data, search]);
  const soldOutCount = (dishes.data ?? []).filter((d) => !d.isAvailable).length;

  return (
    <Drawer
      open={open}
      onClose={onClose}
      title="Sold out"
      description={
        dishes.data
          ? soldOutCount === 0
            ? 'Everything is available. Switch a dish off when it runs out.'
            : `${soldOutCount} sold out. Guests and waiters see it at once.`
          : undefined
      }
    >
      <Input
        type="search"
        placeholder="Find a dish"
        aria-label="Find a dish"
        value={search}
        onChange={(e) => setSearch(e.target.value)}
      />
      <div className="mt-4 space-y-6">
        {dishes.isPending || categories.isPending ? (
          <Skeleton className="h-40" />
        ) : groups.length === 0 ? (
          <p className="py-6 text-center text-sm text-muted">No dishes match.</p>
        ) : (
          groups.map((c) => (
            <section key={c.id} aria-labelledby={`so-${c.id}`}>
              <h3 id={`so-${c.id}`} className="mb-2 text-sm font-semibold text-muted">
                {c.name}
              </h3>
              <ul className="divide-y divide-line rounded-xl border border-line">
                {c.dishes.map((d) => (
                  <li key={d.id} className="px-3 py-2">
                    <Switch
                      checked={d.isAvailable}
                      onCheckedChange={(v) => void toggle(d, v)}
                      label={d.name}
                      description={d.isAvailable ? 'Available' : 'Sold out'}
                    />
                  </li>
                ))}
              </ul>
            </section>
          ))
        )}
      </div>
    </Drawer>
  );
}
