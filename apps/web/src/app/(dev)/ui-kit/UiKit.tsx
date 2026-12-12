'use client';

import Link from 'next/link';
import { useState, type ReactNode } from 'react';
import { ArrowRight, Download, Plus, Search, Trash2, UtensilsCrossed } from 'lucide-react';
import { Permission } from '@scanzaa/shared';
import {
  Avatar,
  Badge,
  Button,
  Card,
  CardBody,
  CardFooter,
  CardHeader,
  ColorPicker,
  DataTable,
  Drawer,
  EmptyState,
  Input,
  Modal,
  Select,
  Skeleton,
  SkeletonText,
  Switch,
  Tabs,
  Textarea,
  useConfirm,
  type DataTableColumn,
} from '@/components/ui';
import { toast } from '@/lib/toast';
import { AuthProvider, useAuth, usePermission } from '@/lib/auth';
import { getSocket, joinRoom } from '@/lib/socket';

function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="space-y-4">
      <h2 className="text-xl font-semibold">{title}</h2>
      {children}
    </section>
  );
}

type DemoRow = { id: string; name: string; category: string; price: number; available: boolean };
const demoRows: DemoRow[] = [
  'Masala Dosa|Breakfast|120',
  'Idli Sambar|Breakfast|80',
  'Paneer Tikka|Starters|260',
  'Veg Biryani|Mains|220',
  'Chicken Biryani|Mains|300',
  'Butter Naan|Breads|50',
  'Filter Coffee|Drinks|40',
  'Mango Lassi|Drinks|90',
  'Gulab Jamun|Desserts|70',
  'Dal Makhani|Mains|210',
  'Gobi Manchurian|Starters|180',
  'Lemon Soda|Drinks|60',
].map((s, i) => {
  const [name = '', category = '', price = '0'] = s.split('|');
  return { id: String(i + 1), name, category, price: Number(price), available: i % 5 !== 3 };
});

const columns: DataTableColumn<DemoRow>[] = [
  {
    id: 'name',
    header: 'Dish',
    sortValue: (r) => r.name,
    cell: (r) => <span className="font-medium">{r.name}</span>,
  },
  { id: 'category', header: 'Category', sortValue: (r) => r.category, hideOnMobile: true },
  {
    id: 'price',
    header: 'Price',
    align: 'right',
    sortValue: (r) => r.price,
    cell: (r) => `₹${r.price}`,
  },
  {
    id: 'available',
    header: 'Status',
    sortValue: (r) => r.available,
    cell: (r) =>
      r.available ? <Badge tone="success">Available</Badge> : <Badge tone="danger">Sold out</Badge>,
  },
];

const BRAND = ['#06B6D4', '#0E7490', '#F97316', '#16A34A', '#DC2626', '#7C3AED', '#0F172A'];

function AuthDemo() {
  const { user, isLoading } = useAuth();
  const canManageUsers = usePermission(Permission.PLATFORM_USERS_MANAGE);
  const canCreateRestaurant = usePermission(Permission.RESTAURANT_CREATE_DELETE);
  if (isLoading) return <SkeletonText lines={2} />;
  return (
    <div className="flex flex-wrap items-center gap-3 text-sm">
      {user ? (
        <>
          <Avatar name={user.name} size="sm" />
          <span>
            Signed in as <strong>{user.name}</strong> ({user.platformRole ?? 'restaurant staff'})
          </span>
        </>
      ) : (
        <span className="text-muted">Signed out (GET /auth/me → 401 → null, no redirect).</span>
      )}
      <Badge tone={canManageUsers ? 'success' : 'neutral'}>
        platformUsers.manage: {String(canManageUsers)}
      </Badge>
      <Badge tone={canCreateRestaurant ? 'success' : 'neutral'}>
        restaurant.createDelete: {String(canCreateRestaurant)}
      </Badge>
    </div>
  );
}

export function UiKit() {
  const confirm = useConfirm();
  const [modalOpen, setModalOpen] = useState(false);
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [drawerLeft, setDrawerLeft] = useState(false);
  const [loading, setLoading] = useState(false);
  const [enabled, setEnabled] = useState(true);
  const [shine, setShine] = useState(false);
  const [primary, setPrimary] = useState('#0E7490');
  const [bg, setBg] = useState('#FFFFFF');
  const [socketState, setSocketState] = useState('idle');

  const fakeSave = () =>
    new Promise<string>((resolve, reject) =>
      setTimeout(
        () => (Math.random() > 0.3 ? resolve('ok') : reject(new Error('The kitchen is closed'))),
        1200,
      ),
    );

  return (
    <AuthProvider>
      <main className="mx-auto max-w-6xl space-y-12 px-4 py-10 sm:px-6 lg:px-8">
        <header className="space-y-2">
          <Badge tone="brand">Dev only</Badge>
          <h1 className="text-3xl font-bold sm:text-4xl">Scanzaa UI kit</h1>
          <p className="max-w-2xl text-muted">
            Every shared component from <code className="text-ink">components/ui</code>. Resize the
            window to check 360 / 768 / 1024 / 1440 px.
          </p>
        </header>

        <Section title="Colours">
          <div className="grid grid-cols-3 gap-2 sm:grid-cols-6 lg:grid-cols-11">
            {[50, 100, 200, 300, 400, 500, 600, 700, 800, 900, 950].map((n) => (
              <div key={n} className="space-y-1 text-xs">
                <div
                  className="h-12 rounded-lg border border-black/5"
                  style={{ background: `var(--color-brand-${n})` }}
                />
                <p className="font-medium">brand-{n}</p>
              </div>
            ))}
          </div>
          <p className="text-sm text-muted">
            Buttons and text on white use brand-700 (5.4:1). brand-500/600 are for accents, borders
            and focus rings.
          </p>
        </Section>

        <Section title="Typography">
          <div className="space-y-2">
            <h1 className="text-4xl font-bold">Heading 1 · Plus Jakarta Sans</h1>
            <h2 className="text-2xl font-semibold">
              Heading 2 · Your restaurant, online in minutes
            </h2>
            <h3 className="text-lg font-semibold">Heading 3 · Live kitchen screen</h3>
            <p className="max-w-2xl">
              Body text is Inter. Guests scan the QR on their table, order from their phone and the
              kitchen sees it instantly.{' '}
              <Link
                href="#"
                className="font-medium text-brand-700 underline-offset-4 hover:underline dark:text-brand-300"
              >
                A text link
              </Link>
              .
            </p>
            <p className="text-sm text-muted">Muted helper text, 14px.</p>
          </div>
        </Section>

        <Section title="Buttons">
          <div className="flex flex-wrap items-center gap-3">
            <Button>Primary</Button>
            <Button variant="secondary">Secondary</Button>
            <Button variant="outline">Outline</Button>
            <Button variant="ghost">Ghost</Button>
            <Button variant="danger" leftIcon={<Trash2 />}>
              Danger
            </Button>
          </div>
          <div className="flex flex-wrap items-center gap-3">
            <Button size="sm">Small</Button>
            <Button size="md">Medium</Button>
            <Button size="lg" rightIcon={<ArrowRight />}>
              Large
            </Button>
            <Button size="icon" variant="outline" aria-label="Add">
              <Plus />
            </Button>
            <Button loading>Saving</Button>
            <Button disabled>Disabled</Button>
            <Button asChild variant="outline" leftIcon={<Download />}>
              <Link href="#buttons">asChild → a Link</Link>
            </Button>
          </div>
        </Section>

        <Section title="Toasts">
          <div className="flex flex-wrap gap-3">
            <Button variant="outline" onClick={() => toast.success('Dish saved')}>
              Success
            </Button>
            <Button variant="outline" onClick={() => toast.error('Could not reach the server')}>
              Error
            </Button>
            <Button
              variant="outline"
              onClick={() => {
                const id = toast.loading('Uploading image…');
                setTimeout(() => toast.success('Image uploaded', { id }), 1500);
              }}
            >
              Loading → success
            </Button>
            <Button
              variant="outline"
              onClick={() =>
                void toast
                  .promise(fakeSave(), { loading: 'Saving menu…', success: 'Menu saved' })
                  .catch(() => undefined)
              }
            >
              Promise (70% success)
            </Button>
            <Button variant="outline" onClick={() => toast.info('Table 4 called a waiter')}>
              Info
            </Button>
          </div>
        </Section>

        <Section title="Form controls">
          <Card>
            <CardBody className="grid gap-5 md:grid-cols-2">
              <Input
                label="Restaurant name"
                placeholder="Spice Garden"
                required
                hint="Shown on your site and QR sheet."
              />
              <Input label="Search" placeholder="Search dishes" leading={<Search />} />
              <Input label="Price" type="number" leading="₹" defaultValue={120} />
              <Input
                label="Email"
                type="email"
                defaultValue="not-an-email"
                error="Enter a valid email address"
              />
              <Select
                label="Category"
                placeholder="Choose a category"
                options={[
                  { value: 'breakfast', label: 'Breakfast' },
                  { value: 'mains', label: 'Mains' },
                  { value: 'drinks', label: 'Drinks' },
                ]}
              />
              <Select label="Disabled" disabled options={[{ value: 'x', label: 'Not editable' }]} />
              <Textarea
                label="Description"
                placeholder="Crispy rice crepe with potato masala"
                wrapperClassName="md:col-span-2"
              />
              <Switch
                checked={enabled}
                onCheckedChange={setEnabled}
                label="Accept QR orders"
                description="Guests can order from their table."
              />
              <Switch checked={shine} onCheckedChange={setShine} label="Small switch" size="sm" />
            </CardBody>
          </Card>
        </Section>

        <Section title="Badges & avatars">
          <div className="flex flex-wrap gap-2">
            <Badge>Neutral</Badge>
            <Badge tone="brand">Brand</Badge>
            <Badge tone="success" dot>
              Active
            </Badge>
            <Badge tone="warning" dot>
              Draft
            </Badge>
            <Badge tone="danger" dot>
              Suspended
            </Badge>
            <Badge tone="info">Preparing</Badge>
          </div>
          <div className="flex items-center -space-x-2">
            <Avatar name="Asha Rao" size="lg" />
            <Avatar name="Ravi Kumar" size="md" />
            <Avatar name="Meena" size="sm" />
            <Avatar name="Broken Image" src="/does-not-exist.png" size="md" />
          </div>
        </Section>

        <Section title="Cards, skeletons & empty state">
          <div className="grid gap-4 md:grid-cols-3">
            <Card>
              <CardHeader
                title="Today's orders"
                description="Since midnight IST"
                action={<Badge tone="brand">Live</Badge>}
              />
              <CardBody>
                <p className="text-3xl font-bold">—</p>
              </CardBody>
              <CardFooter>
                <Button variant="ghost" size="sm">
                  View all
                </Button>
              </CardFooter>
            </Card>
            <Card>
              <CardBody className="space-y-3">
                <Skeleton className="h-32 w-full" />
                <SkeletonText lines={3} />
              </CardBody>
            </Card>
            <EmptyState
              icon={<UtensilsCrossed />}
              title="No dishes yet"
              description="Add your first category and dish to publish the menu."
              action={<Button leftIcon={<Plus />}>Add dish</Button>}
            />
          </div>
        </Section>

        <Section title="Tabs">
          <Card>
            <CardBody>
              <Tabs
                label="Restaurant settings"
                items={[
                  {
                    id: 'general',
                    label: 'General',
                    content: <p className="text-sm">Name, address, tax.</p>,
                  },
                  {
                    id: 'theme',
                    label: 'Theme',
                    content: <p className="text-sm">Colours, fonts, buttons.</p>,
                  },
                  {
                    id: 'ordering',
                    label: 'Ordering',
                    content: <p className="text-sm">Customer / waiter / both.</p>,
                  },
                  { id: 'billing', label: 'Billing', disabled: true, content: null },
                ]}
              />
            </CardBody>
          </Card>
        </Section>

        <Section title="Modal, drawer & confirm">
          <div className="flex flex-wrap gap-3">
            <Button variant="outline" onClick={() => setModalOpen(true)}>
              Open modal
            </Button>
            <Button variant="outline" onClick={() => setDrawerOpen(true)}>
              Open drawer (right)
            </Button>
            <Button variant="outline" onClick={() => setDrawerLeft(true)}>
              Open drawer (left)
            </Button>
            <Button
              variant="danger"
              onClick={async () => {
                const ok = await confirm({
                  title: 'Delete “Masala Dosa”?',
                  description: 'The dish disappears from the menu. Past orders keep it.',
                  confirmLabel: 'Delete',
                  danger: true,
                });
                if (ok) toast.success('Deleted (demo)');
                else toast.info('Cancelled');
              }}
            >
              Confirm (danger)
            </Button>
          </div>
          <Modal
            open={modalOpen}
            onClose={() => setModalOpen(false)}
            title="Add category"
            description="Categories group dishes on the menu."
            closeOnBackdrop={false}
            footer={
              <>
                <Button variant="outline" onClick={() => setModalOpen(false)}>
                  Cancel
                </Button>
                <Button
                  loading={loading}
                  onClick={() => {
                    setLoading(true);
                    setTimeout(() => {
                      setLoading(false);
                      setModalOpen(false);
                      toast.success('Category added (demo)');
                    }, 900);
                  }}
                >
                  Save
                </Button>
              </>
            }
          >
            <div className="space-y-4">
              <Input label="Name" placeholder="Breakfast" />
              <Textarea label="Description" rows={3} />
            </div>
          </Modal>
          <Drawer
            open={drawerOpen}
            onClose={() => setDrawerOpen(false)}
            title="Order #42"
            description="Table 4 · 3 items"
            footer={
              <>
                <Button variant="outline" onClick={() => setDrawerOpen(false)}>
                  Close
                </Button>
                <Button onClick={() => setDrawerOpen(false)}>Mark served</Button>
              </>
            }
          >
            <SkeletonText lines={8} />
          </Drawer>
          <Drawer
            open={drawerLeft}
            onClose={() => setDrawerLeft(false)}
            title="Menu"
            side="left"
            size="sm"
          >
            <nav className="flex flex-col gap-1">
              {['Dashboard', 'Menu', 'Tables', 'Orders', 'Staff'].map((l) => (
                <Button
                  key={l}
                  variant="ghost"
                  className="justify-start"
                  onClick={() => setDrawerLeft(false)}
                >
                  {l}
                </Button>
              ))}
            </nav>
          </Drawer>
        </Section>

        <Section title="Data table">
          <DataTable
            caption="Demo dishes"
            data={demoRows}
            columns={columns}
            getRowId={(r) => r.id}
            pageSize={5}
            defaultSort={{ id: 'name', dir: 'asc' }}
            onRowClick={(r) => toast.info(r.name)}
          />
          <DataTable
            data={[]}
            columns={columns}
            getRowId={(r) => r.id}
            empty="No dishes match your filters."
          />
          <DataTable data={[]} columns={columns} getRowId={(r) => r.id} loading />
        </Section>

        <Section title="Colour picker">
          <div className="grid gap-6 md:grid-cols-2">
            <ColorPicker
              label="Primary"
              value={primary}
              onChange={setPrimary}
              swatches={BRAND}
              contrastWith={bg}
            />
            <ColorPicker
              label="Background"
              value={bg}
              onChange={setBg}
              swatches={['#FFFFFF', '#F8FAFC', '#FFF7ED', '#0F172A']}
            />
          </div>
          <div className="rounded-xl border border-line p-6" style={{ background: bg }}>
            <p className="font-heading text-lg font-semibold" style={{ color: primary }}>
              Preview: primary text on the background
            </p>
          </div>
        </Section>

        <Section title="Auth & permissions">
          <AuthDemo />
        </Section>

        <Section title="Socket">
          <div className="flex flex-wrap items-center gap-3">
            <Button
              variant="outline"
              onClick={async () => {
                setSocketState('connecting…');
                const ack = await joinRoom('join:menu', { slug: 'demo' });
                setSocketState(
                  ack.ok
                    ? `joined ${ack.rooms.join(', ')} (id ${getSocket().id})`
                    : ack.error.message,
                );
              }}
            >
              Join demo menu room
            </Button>
            <code className="text-sm text-muted">{socketState}</code>
          </div>
        </Section>
      </main>
    </AuthProvider>
  );
}
