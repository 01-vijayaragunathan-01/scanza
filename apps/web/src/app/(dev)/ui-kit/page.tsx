import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { UiKit } from './UiKit';

export const metadata: Metadata = { title: 'UI kit', robots: { index: false, follow: false } };

/** Design-system showcase. Dev only (or NEXT_PUBLIC_SHOW_UI_KIT=true on a staging build). */
export default function UiKitPage() {
  if (process.env.NODE_ENV === 'production' && process.env.NEXT_PUBLIC_SHOW_UI_KIT !== 'true')
    notFound();
  return <UiKit />;
}
