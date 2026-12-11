import type { Metadata } from 'next';

type Props = { params: Promise<{ slug: string }> };

export const metadata: Metadata = { robots: { index: false, follow: false } };

/**
 * Tenant site entry: {slug}.renza.in is rewritten here by middleware.ts (opening /sites/… directly is a 404).
 * Placeholder until Prompt 18 builds the themed public site (menu, cart, order tracking).
 */
export default async function TenantSitePage({ params }: Props) {
  const { slug } = await params;
  return (
    <main id="main" className="grid min-h-dvh place-items-center bg-white p-6 text-center">
      <div>
        <p className="text-sm text-muted">{slug}</p>
        <h1 className="mt-1 text-2xl font-semibold text-ink">
          This restaurant’s site is coming soon
        </h1>
      </div>
    </main>
  );
}
