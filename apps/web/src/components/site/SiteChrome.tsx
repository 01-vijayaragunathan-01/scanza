import { MapPin, Phone } from 'lucide-react';
import type { PublicRestaurantDto } from '@renza/shared';
import { publicEnv } from '@/lib/env';

/** Address, phone and a small "Powered by Renza". */
export function SiteFooter({ restaurant }: { restaurant: PublicRestaurantDto }) {
  return (
    <footer className="border-t border-(--t-line) bg-(--t-surface)">
      <div className="mx-auto flex max-w-6xl flex-col gap-3 px-4 py-6 text-sm @3xl:flex-row @3xl:items-center @3xl:justify-between @3xl:px-8">
        <div className="space-y-1.5">
          <p className="font-(family-name:--t-font-heading) font-semibold">{restaurant.name}</p>
          {restaurant.address && (
            <p className="flex items-start gap-2 text-(--t-muted)">
              <MapPin className="mt-0.5 size-4 shrink-0" aria-hidden />
              {restaurant.address}
            </p>
          )}
          {restaurant.phone && (
            <p className="flex items-center gap-2 text-(--t-muted)">
              <Phone className="size-4 shrink-0" aria-hidden />
              <a href={`tel:${restaurant.phone}`} className="underline-offset-2 hover:underline">
                {restaurant.phone}
              </a>
            </p>
          )}
        </div>
        <p className="text-xs text-(--t-muted)">
          Powered by{' '}
          <a
            href={publicEnv.siteUrl}
            className="font-medium underline-offset-2 hover:underline"
            rel="noopener"
          >
            Renza
          </a>
        </p>
      </div>
    </footer>
  );
}

/** Plain (unthemed) page for a site that can't be shown: suspended, draft or the API is down. */
export function SiteMessage({ title, message }: { title: string; message: string }) {
  return (
    <main id="main" className="grid min-h-dvh place-items-center bg-white p-6 text-center text-ink">
      <div className="max-w-sm">
        <h1 className="text-2xl font-semibold">{title}</h1>
        <p className="mt-2 text-muted">{message}</p>
      </div>
    </main>
  );
}
