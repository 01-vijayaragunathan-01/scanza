import { activityChanges, activityDetails } from '@scanzaa/shared';
import { formatPrice } from '@/lib/format';
import { JsonView } from './JsonView';

const FIELD_LABELS: Record<string, string> = {
  qrOrdering: 'QR ordering',
  isAvailable: 'Available',
  isVeg: 'Vegetarian',
  isActive: 'Active',
  isNewUser: 'New account',
  imageUrl: 'Photo',
  logoUrl: 'Logo',
  gstin: 'GSTIN',
  fssaiNumber: 'FSSAI number',
  fssaiExpiresOn: 'FSSAI expires on',
  gstCertUrl: 'GST certificate',
  fssaiCertUrl: 'FSSAI certificate',
  priceInPaise: 'Price',
  taxPercent: 'Tax %',
  number: 'Bill number',
  wasPaise: 'Was',
  userAgent: 'Browser',
};

/** "site.sections.about.title" → "Site › Sections › About › Title". */
function fieldLabel(field: string): string {
  return field
    .split('.')
    .map((part) => {
      if (FIELD_LABELS[part]) return FIELD_LABELS[part];
      const words = part
        .replace(/Paise$/, '')
        .replace(/([a-z0-9])([A-Z])/g, '$1 $2')
        .replace(/[-_]/g, ' ')
        .toLowerCase();
      return words.charAt(0).toUpperCase() + words.slice(1);
    })
    .join(' › ');
}

function Value({ field, value }: { field: string; value: unknown }) {
  if (value === null || value === undefined || value === '') {
    return <span className="text-muted italic">empty</span>;
  }
  if (typeof value === 'boolean') return <>{value ? 'Yes' : 'No'}</>;
  if (typeof value === 'number') {
    return <>{/Paise$/.test(field) ? formatPrice(value) : value}</>;
  }
  if (typeof value === 'string') {
    return (
      <>
        {/^#[0-9a-f]{6}$/i.test(value) && (
          <span
            aria-hidden
            className="mr-1.5 inline-block size-3.5 rounded-sm border border-line align-text-bottom"
            style={{ backgroundColor: value }}
          />
        )}
        {value}
      </>
    );
  }
  if (Array.isArray(value) && value.every((v) => typeof v !== 'object')) {
    return value.length ? (
      <>{value.join(', ')}</>
    ) : (
      <span className="text-muted italic">empty</span>
    );
  }
  return (
    <code className="font-mono text-xs whitespace-pre-wrap">{JSON.stringify(value, null, 1)}</code>
  );
}

/** An activity record in plain words: old → new for every field, then the rest; the raw record is one click away. */
export function ActivityDetails({ meta }: { meta: unknown }) {
  const changes = activityChanges(meta);
  const details = activityDetails(meta);
  const savedUnchanged =
    changes.length === 0 && Array.isArray((meta as { diff?: unknown } | null)?.diff);
  return (
    <>
      {(changes.length > 0 || savedUnchanged) && (
        <section>
          <h3 className="mb-2 text-sm font-medium text-ink">What changed</h3>
          {savedUnchanged ? (
            <p className="text-sm text-muted">Saved without changing anything.</p>
          ) : (
            <ul className="divide-y divide-line rounded-lg border border-line text-sm">
              {changes.map((c, i) => (
                <li key={`${c.field}-${i}`} className="p-3">
                  <p className="font-medium text-ink">{fieldLabel(c.field)}</p>
                  <dl className="mt-1 grid grid-cols-[3.5rem_minmax(0,1fr)] gap-y-1 break-words">
                    <dt className="text-muted">Before</dt>
                    <dd className="text-ink/80">
                      <Value field={c.field} value={c.from} />
                    </dd>
                    <dt className="text-muted">After</dt>
                    <dd className="text-ink">
                      <Value field={c.field} value={c.to} />
                    </dd>
                  </dl>
                </li>
              ))}
            </ul>
          )}
        </section>
      )}
      {details.length > 0 && (
        <section>
          <h3 className="mb-2 text-sm font-medium text-ink">Details</h3>
          <dl className="grid grid-cols-[7rem_minmax(0,1fr)] gap-x-3 gap-y-2 text-sm break-words">
            {details.map((d) => (
              <div key={d.field} className="contents">
                <dt className="text-muted">{fieldLabel(d.field)}</dt>
                <dd className="text-ink">
                  <Value field={d.field} value={d.value} />
                </dd>
              </div>
            ))}
          </dl>
        </section>
      )}
      {meta == null ? (
        <p className="text-sm text-muted">No extra details were recorded.</p>
      ) : (
        <details className="text-sm">
          <summary className="cursor-pointer text-muted">Raw record</summary>
          <div className="mt-2">
            <JsonView value={meta} />
          </div>
        </details>
      )}
    </>
  );
}
