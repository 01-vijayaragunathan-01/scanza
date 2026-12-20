/**
 * Activity records: what exactly changed, as old → new pairs. The API stores them (`meta.diff`), the Super Admin's
 * activity page reads them, and older records in other shapes are understood too.
 */

export type ActivityChange = { field: string; from: unknown; to: unknown };

const isObject = (v: unknown): v is Record<string, unknown> =>
  typeof v === 'object' && v !== null && !Array.isArray(v);
/** Not filled in: null, undefined and '' mean the same to the person who saved the form. */
const isBlank = (v: unknown) => v === null || v === undefined || v === '';
/** Key order doesn't count: Postgres returns JSON with its keys in another order than they were saved. */
const stable = (v: unknown) =>
  JSON.stringify(v, (_k, x: unknown) =>
    isObject(x) ? Object.fromEntries(Object.entries(x).sort(([a], [b]) => (a < b ? -1 : 1))) : x,
  );
const same = (a: unknown, b: unknown) => (isBlank(a) && isBlank(b)) || stable(a) === stable(b);

/** Website sections: a list of objects that each have their own `type`. */
function byType(v: unknown): Map<string, Record<string, unknown>> | null {
  if (!Array.isArray(v) || v.length === 0) return null;
  const map = new Map<string, Record<string, unknown>>();
  for (const item of v) {
    if (!isObject(item) || typeof item.type !== 'string' || map.has(item.type)) return null;
    map.set(item.type, item);
  }
  return map;
}

/**
 * Every field that differs, with dotted paths ("colors.primary", "site.sections.about.title"). Website sections are
 * matched by type, so moving one is a single "order" change; any other list is compared as a whole.
 */
export function diffChanges(before: unknown, after: unknown, path = ''): ActivityChange[] {
  if (same(before, after)) return [];
  const at = (key: string) => (path ? `${path}.${key}` : key);

  const oldSections = byType(before);
  const newSections = byType(after);
  if (oldSections && newSections) {
    const from = [...oldSections.keys()];
    const to = [...newSections.keys()];
    const out: ActivityChange[] = same(from, to) ? [] : [{ field: at('order'), from, to }];
    for (const type of new Set([...from, ...to])) {
      out.push(...diffChanges(oldSections.get(type), newSections.get(type), at(type)));
    }
    return out;
  }
  if (isObject(before) && isObject(after)) {
    return [...new Set([...Object.keys(before), ...Object.keys(after)])].flatMap((k) =>
      diffChanges(before[k], after[k], at(k)),
    );
  }
  return [{ field: path || 'value', from: before ?? null, to: after ?? null }];
}

const STRUCTURE = new Set(['diff', 'changes', 'before', 'from', 'to', 'changed', 'previousStatus']);
const isPair = (v: unknown): v is { from: unknown; to: unknown } =>
  isObject(v) && 'from' in v && 'to' in v;

/** The changes held in a record's meta, whichever way it was written. */
export function activityChanges(meta: unknown): ActivityChange[] {
  if (!isObject(meta)) return [];
  if (Array.isArray(meta.diff)) {
    return meta.diff.filter((c): c is ActivityChange => isObject(c) && typeof c.field === 'string');
  }
  const out: ActivityChange[] = [];
  if (isObject(meta.changes)) {
    const before = isObject(meta.before) ? meta.before : {};
    for (const [field, to] of Object.entries(meta.changes)) {
      const known = field in before;
      if (known) out.push(...diffChanges(before[field], to, field));
      else {
        const from = field === 'status' ? (meta.previousStatus ?? null) : null;
        out.push({ field, from, to });
      }
    }
  }
  if ('from' in meta && 'to' in meta) out.push({ field: 'value', from: meta.from, to: meta.to });
  for (const [field, v] of Object.entries(meta)) {
    if (!STRUCTURE.has(field) && isPair(v)) out.push({ field, from: v.from, to: v.to });
  }
  return out;
}

/** Everything else in the meta (names, reasons, totals), without the change lists. */
export function activityDetails(meta: unknown): { field: string; value: unknown }[] {
  if (!isObject(meta)) return [];
  return Object.entries(meta)
    .filter(([k, v]) => !STRUCTURE.has(k) && !isPair(v) && !isBlank(v))
    .map(([field, value]) => ({ field, value }));
}

/** What the record is about, in a few words: "Masala Dosa", "Order #14", "SG/2026-27/00127". */
export function activitySubject(meta: unknown): string | null {
  if (!isObject(meta)) return null;
  const order = typeof meta.orderNumber === 'number' ? `Order #${meta.orderNumber}` : null;
  const name = ['number', 'name', 'label', 'restaurantName', 'email', 'slug']
    .map((k) => meta[k])
    .find((v): v is string => typeof v === 'string' && v !== '');
  return [order, name].filter(Boolean).join(' · ') || null;
}
