import { Construction, ShieldX } from 'lucide-react';
import { EmptyState } from '@/components/ui/EmptyState';

/** Page header used by dashboard pages. */
export function PageHeader({ title, description }: { title: string; description?: string }) {
  return (
    <div className="mb-6">
      <h1 className="font-heading text-2xl font-bold tracking-tight text-ink sm:text-3xl">
        {title}
      </h1>
      {description && <p className="mt-1 text-sm text-muted">{description}</p>}
    </div>
  );
}

/** Placeholder for a section whose screen is built in a later prompt (keeps the shell navigable meanwhile). */
export function ComingSoon({ title, description }: { title: string; description?: string }) {
  return (
    <>
      <PageHeader title={title} description={description} />
      <div className="rounded-2xl border border-dashed border-line bg-white">
        <EmptyState
          icon={<Construction />}
          title="This screen is on its way"
          description="It’s part of an upcoming release. The menu already shows every screen your role can open."
        />
      </div>
    </>
  );
}

/** A section the user's role can't open (the API refuses it too). */
export function NoAccess() {
  return (
    <div className="rounded-2xl border border-line bg-white">
      <EmptyState
        icon={<ShieldX />}
        title="You don’t have access to this page"
        description="Your role doesn’t include this. Ask your owner or a Renza admin if you need it."
      />
    </div>
  );
}
