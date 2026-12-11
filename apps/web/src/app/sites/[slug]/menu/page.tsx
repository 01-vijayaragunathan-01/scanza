import type { Metadata } from 'next';
import { getSiteMenu, getSiteRestaurant } from '@/components/site/data';
import { SiteMenu } from '@/components/site/SiteMenu';

type Props = { params: Promise<{ slug: string }> };

export const metadata: Metadata = { title: 'Menu' };

/** Server-rendered menu (visible before any JS loads); ordering bits hydrate on top. */
export default async function TenantMenuPage({ params }: Props) {
  const { slug } = await params;
  const [r, m] = await Promise.all([getSiteRestaurant(slug), getSiteMenu(slug)]);
  if (!r.ok) return null; // the layout already shows why
  if (!m.ok) {
    return (
      <div className="mx-auto max-w-md px-6 py-16 text-center">
        <h1 className="font-(family-name:--t-font-heading) text-2xl font-bold">
          The menu didn’t load
        </h1>
        <p className="mt-2 text-(--t-muted)">Please refresh the page in a moment.</p>
      </div>
    );
  }
  return (
    <>
      <h1 className="sr-only">Menu</h1>
      {m.data.categories.length === 0 ? (
        <p className="mx-auto max-w-md px-6 py-16 text-center text-(--t-muted)">
          The menu is being updated. Please ask a member of staff.
        </p>
      ) : (
        <SiteMenu restaurant={r.data} menu={m.data} />
      )}
    </>
  );
}
