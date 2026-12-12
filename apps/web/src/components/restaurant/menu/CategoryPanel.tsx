'use client';

import { useState, type FormEvent } from 'react';
import {
  ArrowDown,
  ArrowUp,
  Eye,
  EyeOff,
  MoreHorizontal,
  Pencil,
  Plus,
  Trash2,
} from 'lucide-react';
import type { MenuCategoryDto } from '@scanzaa/shared';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { Input } from '@/components/ui/Input';
import { Menu, type MenuItem } from '@/components/ui/Menu';
import { Modal } from '@/components/ui/Modal';
import { Skeleton } from '@/components/ui/Skeleton';
import { cn } from '@/lib/cn';
import { formatNumber } from '@/lib/format';
import { SortableList } from '../SortableList';

export const ALL = 'all';

const rowProps = (active: boolean) => ({
  variant: active ? ('secondary' as const) : ('ghost' as const),
  'aria-current': active ? ('true' as const) : undefined,
  className: cn('h-auto min-w-0 flex-1 justify-between px-3 py-2', active && 'font-semibold'),
});

/**
 * Categories sidebar: "All dishes", then every category in menu order (drag or arrow keys to reorder),
 * add / rename / hide / delete. Selection is the parent's (it filters the dish grid).
 */
export function CategoryPanel({
  categories,
  loading,
  selected,
  onSelect,
  onCreate,
  onRename,
  onToggle,
  onDelete,
  onReorder,
}: {
  categories: MenuCategoryDto[] | undefined;
  loading: boolean;
  selected: string;
  onSelect: (id: string) => void;
  onCreate: (name: string) => Promise<boolean>;
  onRename: (c: MenuCategoryDto, name: string) => Promise<boolean>;
  onToggle: (c: MenuCategoryDto) => void;
  onDelete: (c: MenuCategoryDto) => void;
  onReorder: (ids: string[]) => void;
}) {
  const [name, setName] = useState('');
  const [adding, setAdding] = useState(false);
  const [renaming, setRenaming] = useState<MenuCategoryDto | null>(null);
  const [newName, setNewName] = useState('');
  const [saving, setSaving] = useState(false);
  const total = categories?.reduce((n, c) => n + c.dishCount, 0) ?? 0;

  const add = async (e: FormEvent) => {
    e.preventDefault();
    if (!name.trim()) return;
    setAdding(true);
    if (await onCreate(name.trim())) setName('');
    setAdding(false);
  };

  const rename = async (e: FormEvent) => {
    e.preventDefault();
    if (!renaming || !newName.trim()) return;
    setSaving(true);
    if (await onRename(renaming, newName.trim())) setRenaming(null);
    setSaving(false);
  };

  return (
    <section
      aria-labelledby="categories-title"
      className="rounded-2xl border border-line bg-white p-3 shadow-card"
    >
      <h2 id="categories-title" className="px-2 pt-1 pb-2 font-heading text-base font-semibold">
        Categories
      </h2>

      <div className="flex">
        <Button {...rowProps(selected === ALL)} onClick={() => onSelect(ALL)}>
          <span>All dishes</span>
          <span className="text-xs tabular-nums text-muted">{formatNumber(total)}</span>
        </Button>
      </div>

      {loading ? (
        <div className="mt-2 flex flex-col gap-2 px-2">
          {[0, 1, 2].map((i) => (
            <Skeleton key={i} className="h-8" />
          ))}
        </div>
      ) : (
        <div className="mt-1 max-h-80 overflow-y-auto lg:max-h-none">
          <SortableList
            label="Categories, in menu order"
            items={categories ?? []}
            getId={(c) => c.id}
            getLabel={(c) => c.name}
            onReorder={onReorder}
            className="flex flex-col gap-0.5"
            renderItem={(c, { handle, move, index, count }) => {
              const items: MenuItem[] = [
                {
                  label: 'Rename',
                  icon: <Pencil />,
                  onSelect: () => {
                    setNewName(c.name);
                    setRenaming(c);
                  },
                },
                {
                  label: c.isActive ? 'Hide from menu' : 'Show on menu',
                  icon: c.isActive ? <EyeOff /> : <Eye />,
                  onSelect: () => onToggle(c),
                },
                ...(index > 0
                  ? [{ label: 'Move up', icon: <ArrowUp />, onSelect: () => move(-1) }]
                  : []),
                ...(index < count - 1
                  ? [{ label: 'Move down', icon: <ArrowDown />, onSelect: () => move(1) }]
                  : []),
                { label: 'Delete', icon: <Trash2 />, danger: true, onSelect: () => onDelete(c) },
              ];
              return (
                <div className="flex items-center gap-0.5">
                  {handle}
                  <Button {...rowProps(selected === c.id)} onClick={() => onSelect(c.id)}>
                    <span className="min-w-0 truncate">{c.name}</span>
                    <span className="flex shrink-0 items-center gap-1.5">
                      {!c.isActive && <Badge tone="warning">Hidden</Badge>}
                      <span className="text-xs tabular-nums text-muted">{c.dishCount}</span>
                    </span>
                  </Button>
                  <Menu
                    label={`${c.name} options`}
                    trigger={<MoreHorizontal />}
                    triggerProps={{ variant: 'ghost', size: 'icon', className: 'size-8' }}
                    items={items}
                  />
                </div>
              );
            }}
          />
        </div>
      )}

      <form
        onSubmit={(e) => void add(e)}
        className="mt-3 flex items-end gap-2 border-t border-line px-1 pt-3"
      >
        <Input
          label="New category"
          placeholder="e.g. Starters"
          maxLength={60}
          value={name}
          onChange={(e) => setName(e.target.value)}
          wrapperClassName="flex-1"
        />
        <Button
          type="submit"
          variant="secondary"
          size="icon"
          aria-label="Add category"
          loading={adding}
          disabled={!name.trim()}
        >
          <Plus />
        </Button>
      </form>

      <Modal
        open={renaming !== null}
        onClose={() => setRenaming(null)}
        title="Rename category"
        size="sm"
        footer={
          <>
            <Button variant="outline" onClick={() => setRenaming(null)}>
              Cancel
            </Button>
            <Button
              type="submit"
              form="rename-category"
              loading={saving}
              disabled={!newName.trim()}
            >
              Save
            </Button>
          </>
        }
      >
        <form id="rename-category" onSubmit={(e) => void rename(e)}>
          <Input
            label="Name"
            maxLength={60}
            value={newName}
            onChange={(e) => setNewName(e.target.value)}
            data-autofocus
          />
        </form>
      </Modal>
    </section>
  );
}
