'use client';

import { useState, type ReactNode } from 'react';
import Image from 'next/image';
import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  ArrowDown,
  ArrowUp,
  MoreHorizontal,
  Pencil,
  Plus,
  Search,
  Star,
  Trash2,
  UtensilsCrossed,
} from 'lucide-react';
import type { DishDto, MenuCategoryDto, PaginationMeta } from '@scanzaa/shared';
import { PageHeader } from '@/components/dashboard/ComingSoon';
import { VegMark } from '@/components/tenant/MenuParts';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { useConfirm } from '@/components/ui/ConfirmDialog';
import { EmptyState } from '@/components/ui/EmptyState';
import { Input } from '@/components/ui/Input';
import { Menu, type MenuItem } from '@/components/ui/Menu';
import { Pagination } from '@/components/ui/Pagination';
import { Select } from '@/components/ui/Select';
import { Skeleton } from '@/components/ui/Skeleton';
import { Switch } from '@/components/ui/Switch';
import { apiDelete, apiGet, apiGetPage, apiPatch, apiPost, getErrorMessage } from '@/lib/api';
import { formatPrice, plural } from '@/lib/format';
import { useDebouncedValue } from '@/lib/hooks';
import { toast } from '@/lib/toast';
import { SortableList } from '../SortableList';
import { ALL, CategoryPanel } from './CategoryPanel';
import { DishDrawer } from './DishDrawer';

const PAGE_SIZE = 100;
type Filter = '' | 'true' | 'false';
type DishPage = { data: DishDto[]; meta: PaginationMeta };

/** /r/[restaurantId]/menu — categories + dishes (SCANZAA.md Prompt 17). */
export function MenuManager({ restaurantId }: { restaurantId: string }) {
  const qc = useQueryClient();
  const confirm = useConfirm();
  const base = `/restaurants/${restaurantId}`;
  const categoriesKey = ['r', restaurantId, 'categories'] as const;
  const dishesKey = ['r', restaurantId, 'dishes'] as const;

  const [category, setCategory] = useState(ALL);
  const [searchInput, setSearchInput] = useState('');
  const search = useDebouncedValue(searchInput.trim());
  const [veg, setVeg] = useState<Filter>('');
  const [available, setAvailable] = useState<Filter>('');
  const [page, setPage] = useState(1);
  const [editing, setEditing] = useState<DishDto | null | undefined>(undefined); // undefined = closed

  const categories = useQuery({
    queryKey: categoriesKey,
    queryFn: () => apiGet<MenuCategoryDto[]>(`${base}/categories`),
  });
  const cats = categories.data ?? [];
  const catName = new Map(cats.map((c) => [c.id, c]));

  const params = {
    page,
    limit: PAGE_SIZE,
    ...(category !== ALL ? { categoryId: category } : {}),
    ...(search ? { search } : {}),
    ...(veg ? { isVeg: veg } : {}),
    ...(available ? { isAvailable: available } : {}),
  };
  const dishes = useQuery({
    queryKey: [...dishesKey, params],
    queryFn: () => apiGetPage<DishDto>(`${base}/dishes`, { params }),
    placeholderData: keepPreviousData,
  });
  const list = dishes.data?.data ?? [];
  const meta = dishes.data?.meta;
  const filtered = !!(search || veg || available);
  // The API reorders a whole category at once, so dragging needs that full, unfiltered list on screen.
  const canSort = category !== ALL && !filtered && (meta?.totalPages ?? 1) <= 1;

  const refresh = () => {
    void qc.invalidateQueries({ queryKey: categoriesKey });
    void qc.invalidateQueries({ queryKey: dishesKey });
  };
  const resetPage =
    <T,>(set: (v: T) => void) =>
    (v: T) => {
      set(v);
      setPage(1);
    };

  // ---------- categories ----------

  const createCategory = async (name: string) => {
    try {
      const c = await apiPost<MenuCategoryDto>(`${base}/categories`, { name });
      toast.success(`${c.name} added`);
      await qc.invalidateQueries({ queryKey: categoriesKey });
      setCategory(c.id);
      setPage(1);
      return true;
    } catch (err) {
      toast.error(getErrorMessage(err));
      return false;
    }
  };
  const renameCategory = async (c: MenuCategoryDto, name: string) => {
    if (name === c.name) return true;
    try {
      await apiPatch(`${base}/categories/${c.id}`, { name });
      toast.success('Category renamed');
      void qc.invalidateQueries({ queryKey: categoriesKey });
      return true;
    } catch (err) {
      toast.error(getErrorMessage(err));
      return false;
    }
  };
  const toggleCategory = useMutation({
    mutationFn: (c: MenuCategoryDto) =>
      apiPatch(`${base}/categories/${c.id}`, { isActive: !c.isActive }),
    onSuccess: (_d, c) =>
      toast.success(c.isActive ? `${c.name} is hidden from guests` : `${c.name} is on the menu`),
    onError: (err) => toast.error(getErrorMessage(err)),
    onSettled: () => qc.invalidateQueries({ queryKey: categoriesKey }),
  });
  const deleteCategory = async (c: MenuCategoryDto) => {
    if (c.dishCount > 0) {
      toast.error(
        `Move or delete the ${plural(c.dishCount, 'dish', 'dishes')} in ${c.name} first.`,
      );
      return;
    }
    const ok = await confirm({
      title: `Delete ${c.name}?`,
      description: 'The empty category is removed from the menu.',
      confirmLabel: 'Delete category',
      danger: true,
    });
    if (!ok) return;
    try {
      await apiDelete(`${base}/categories/${c.id}`);
      toast.success(`${c.name} deleted`);
      if (category === c.id) setCategory(ALL);
      void qc.invalidateQueries({ queryKey: categoriesKey });
    } catch (err) {
      toast.error(getErrorMessage(err));
    }
  };
  const reorderCategories = useMutation({
    mutationFn: (ids: string[]) => apiPatch(`${base}/categories/reorder`, { ids }),
    onMutate: (ids) => {
      qc.setQueryData<MenuCategoryDto[]>(categoriesKey, (old) =>
        old ? ids.map((id) => old.find((c) => c.id === id)!).filter(Boolean) : old,
      );
    },
    onSuccess: () => toast.success('Category order saved'),
    onError: (err) => toast.error(getErrorMessage(err)),
    onSettled: () => qc.invalidateQueries({ queryKey: categoriesKey }),
  });

  // ---------- dishes ----------

  const patchDishInCache = (id: string, patch: Partial<DishDto>) => {
    qc.setQueriesData<DishPage>({ queryKey: dishesKey }, (old) =>
      old ? { ...old, data: old.data.map((d) => (d.id === id ? { ...d, ...patch } : d)) } : old,
    );
  };
  const availability = useMutation({
    mutationFn: ({ dish, isAvailable }: { dish: DishDto; isAvailable: boolean }) =>
      apiPatch(`${base}/dishes/${dish.id}/availability`, { isAvailable }),
    onMutate: ({ dish, isAvailable }) => patchDishInCache(dish.id, { isAvailable }),
    onSuccess: (_d, { dish, isAvailable }) =>
      toast.success(isAvailable ? `${dish.name} is available` : `${dish.name} is sold out`),
    onError: (err, { dish }) => {
      patchDishInCache(dish.id, { isAvailable: dish.isAvailable });
      toast.error(getErrorMessage(err));
    },
    onSettled: () => qc.invalidateQueries({ queryKey: dishesKey }),
  });
  const reorderDishes = useMutation({
    mutationFn: (ids: string[]) =>
      apiPatch(`${base}/dishes/reorder`, { categoryId: category, ids }),
    onSuccess: () => toast.success('Dish order saved'),
    onError: (err) => toast.error(getErrorMessage(err)),
    onSettled: () => qc.invalidateQueries({ queryKey: dishesKey }),
  });
  const deleteDish = async (d: DishDto) => {
    const ok = await confirm({
      title: `Delete ${d.name}?`,
      description: 'It disappears from the menu. Past orders keep their line items.',
      confirmLabel: 'Delete dish',
      danger: true,
    });
    if (!ok) return;
    try {
      await apiDelete(`${base}/dishes/${d.id}`);
      toast.success(`${d.name} deleted`);
      refresh();
    } catch (err) {
      toast.error(getErrorMessage(err));
    }
  };

  const selectedCat = category === ALL ? null : catName.get(category);
  const noCategories = categories.isSuccess && cats.length === 0;

  return (
    <>
      <PageHeader
        title="Menu"
        description="Categories and dishes as guests see them. Changes go live at once."
        actions={
          <Button leftIcon={<Plus />} disabled={cats.length === 0} onClick={() => setEditing(null)}>
            Add dish
          </Button>
        }
      />

      <div className="grid items-start gap-5 lg:grid-cols-[17rem_minmax(0,1fr)]">
        <CategoryPanel
          categories={categories.data}
          loading={categories.isPending}
          selected={category}
          onSelect={resetPage(setCategory)}
          onCreate={createCategory}
          onRename={renameCategory}
          onToggle={(c) => toggleCategory.mutate(c)}
          onDelete={(c) => void deleteCategory(c)}
          onReorder={(ids) => reorderCategories.mutate(ids)}
        />

        <section aria-labelledby="dishes-title" className="min-w-0">
          <div className="mb-4 flex flex-wrap items-end gap-3">
            <h2 id="dishes-title" className="sr-only">
              {selectedCat ? `Dishes in ${selectedCat.name}` : 'All dishes'}
            </h2>
            <Input
              type="search"
              label="Search dishes"
              placeholder="Name or description"
              leading={<Search aria-hidden />}
              value={searchInput}
              onChange={(e) => {
                setSearchInput(e.target.value);
                setPage(1);
              }}
              wrapperClassName="min-w-48 flex-1"
            />
            <Select
              label="Type"
              value={veg}
              onChange={(e) => resetPage(setVeg)(e.target.value as Filter)}
              options={[
                { value: '', label: 'Veg & non-veg' },
                { value: 'true', label: 'Veg only' },
                { value: 'false', label: 'Non-veg only' },
              ]}
              wrapperClassName="w-40"
            />
            <Select
              label="Availability"
              value={available}
              onChange={(e) => resetPage(setAvailable)(e.target.value as Filter)}
              options={[
                { value: '', label: 'All dishes' },
                { value: 'true', label: 'Available' },
                { value: 'false', label: 'Sold out' },
              ]}
              wrapperClassName="w-40"
            />
          </div>

          <p className="mb-3 text-sm text-muted" aria-live="polite">
            {meta
              ? `${plural(meta.total, 'dish', 'dishes')}${selectedCat ? ` in ${selectedCat.name}` : ''}${
                  filtered ? ' match' : ''
                }`
              : ' '}
            {meta && meta.total > 1 && (
              <>
                {' · '}
                {canSort
                  ? 'drag the grip to reorder'
                  : category === ALL
                    ? 'pick a category to reorder its dishes'
                    : 'clear the filters to reorder'}
              </>
            )}
          </p>

          {dishes.isPending ? (
            <div className="grid gap-3 sm:grid-cols-2 2xl:grid-cols-3">
              {[0, 1, 2, 3].map((i) => (
                <Skeleton key={i} className="h-36 rounded-2xl" />
              ))}
            </div>
          ) : dishes.isError ? (
            <EmptyState
              title="Couldn’t load the dishes"
              description={getErrorMessage(dishes.error)}
              action={
                <Button variant="outline" onClick={() => void dishes.refetch()}>
                  Try again
                </Button>
              }
            />
          ) : list.length === 0 ? (
            <EmptyState
              icon={<UtensilsCrossed />}
              title={
                noCategories
                  ? 'Start with a category'
                  : filtered
                    ? 'No dishes match'
                    : 'No dishes here yet'
              }
              description={
                noCategories
                  ? 'Add a category such as “Starters” on the left, then add its dishes.'
                  : filtered
                    ? 'Try another search or filter.'
                    : 'Add the first dish to this menu.'
              }
              action={
                !noCategories &&
                !filtered && (
                  <Button leftIcon={<Plus />} onClick={() => setEditing(null)}>
                    Add dish
                  </Button>
                )
              }
            />
          ) : (
            <SortableList
              label={selectedCat ? `Dishes in ${selectedCat.name}` : 'Dishes'}
              layout="grid"
              items={list}
              getId={(d) => d.id}
              getLabel={(d) => d.name}
              disabled={!canSort}
              onReorder={(ids) => reorderDishes.mutate(ids)}
              className="grid gap-3 sm:grid-cols-2 2xl:grid-cols-3"
              renderItem={(d, { handle, move, index, count }) => (
                <DishTile
                  dish={d}
                  categoryName={category === ALL ? catName.get(d.categoryId)?.name : undefined}
                  hiddenCategory={catName.get(d.categoryId)?.isActive === false}
                  handle={handle}
                  onEdit={() => setEditing(d)}
                  onToggle={(isAvailable) => availability.mutate({ dish: d, isAvailable })}
                  menu={[
                    { label: 'Edit', icon: <Pencil />, onSelect: () => setEditing(d) },
                    ...(canSort && index > 0
                      ? [{ label: 'Move earlier', icon: <ArrowUp />, onSelect: () => move(-1) }]
                      : []),
                    ...(canSort && index < count - 1
                      ? [{ label: 'Move later', icon: <ArrowDown />, onSelect: () => move(1) }]
                      : []),
                    {
                      label: 'Delete',
                      icon: <Trash2 />,
                      danger: true,
                      onSelect: () => void deleteDish(d),
                    },
                  ]}
                />
              )}
            />
          )}

          {meta && meta.totalPages > 1 && (
            <Pagination
              className="mt-4"
              page={meta.page}
              pageSize={meta.limit}
              total={meta.total}
              onPageChange={setPage}
            />
          )}
        </section>
      </div>

      <DishDrawer
        open={editing !== undefined}
        onClose={() => setEditing(undefined)}
        restaurantId={restaurantId}
        dish={editing ?? null}
        categories={cats}
        defaultCategoryId={category !== ALL ? category : (cats[0]?.id ?? '')}
        onSaved={refresh}
      />
    </>
  );
}

function DishTile({
  dish: d,
  categoryName,
  hiddenCategory,
  handle,
  onEdit,
  onToggle,
  menu,
}: {
  dish: DishDto;
  categoryName?: string;
  hiddenCategory: boolean;
  handle: ReactNode;
  onEdit: () => void;
  onToggle: (isAvailable: boolean) => void;
  menu: MenuItem[];
}) {
  return (
    <article className="flex h-full flex-col gap-3 rounded-2xl border border-line bg-white p-3 shadow-card">
      <div className="flex gap-3">
        <div className="relative size-20 shrink-0 overflow-hidden rounded-xl bg-surface">
          {d.imageUrl ? (
            <Image
              src={d.imageUrl}
              alt=""
              fill
              sizes="80px"
              unoptimized
              className={d.isAvailable ? 'object-cover' : 'object-cover grayscale'}
            />
          ) : (
            <UtensilsCrossed className="absolute inset-0 m-auto size-6 text-muted" aria-hidden />
          )}
        </div>
        <div className="min-w-0 flex-1">
          <div className="flex items-start gap-2">
            <VegMark isVeg={d.isVeg} className="mt-0.5" />
            <h3 className="min-w-0 flex-1 font-medium leading-snug text-ink">{d.name}</h3>
          </div>
          <p className="mt-1 font-semibold tabular-nums">{formatPrice(d.priceInPaise)}</p>
          <div className="mt-1 flex flex-wrap gap-1">
            {categoryName && <Badge>{categoryName}</Badge>}
            {d.isFeatured && (
              <Badge tone="brand">
                <Star className="size-3" aria-hidden /> Featured
              </Badge>
            )}
            {!d.isAvailable && <Badge tone="danger">Sold out</Badge>}
            {hiddenCategory && <Badge tone="warning">Category hidden</Badge>}
          </div>
        </div>
      </div>
      <div className="mt-auto flex items-center justify-between gap-2 border-t border-line pt-2">
        <Switch
          size="sm"
          checked={d.isAvailable}
          onCheckedChange={onToggle}
          label={
            <>
              Available<span className="sr-only">: {d.name}</span>
            </>
          }
          className="items-center"
        />
        <div className="flex items-center">
          {handle}
          <Button
            variant="ghost"
            size="icon"
            className="size-8"
            aria-label={`Edit ${d.name}`}
            onClick={onEdit}
          >
            <Pencil />
          </Button>
          <Menu
            label={`${d.name} options`}
            trigger={<MoreHorizontal />}
            triggerProps={{ variant: 'ghost', size: 'icon', className: 'size-8' }}
            items={menu}
          />
        </div>
      </div>
    </article>
  );
}
