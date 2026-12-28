import { Prisma } from '@ibms/db';

/**
 * OWNER DECISION 240/1 — WHAT AN AUDIT ROW MAY CARRY.
 *
 * «من الآن فصاعداً، صف السجلّ يحمل رقم السجل وأسماء الحقول التي تغيّرت». The trail takes no change and
 * no deletion, for anybody, so a name written into it can never be erased. This is the ONE place that
 * decides, and it decides by the shape of the VALUE, not by a list of call sites: a new service that
 * hands a name to `AuditService` is stopped here without anybody remembering to.
 *
 * Kept: ids, dates, amounts, numbers, yes/no, and words this system's own schema declares (a status,
 * a kind). Everything else is TEXT: the row says which field it was, and the text goes, encrypted, to
 * `RecordHistoryText`, which belongs to the record and is erased with the customer.
 *
 * ⚠️ A word we do not recognise is withheld, not kept. The cost of a miss is an encrypted copy the
 * audit screen puts back in its place; the cost of the other mistake is a name nobody can remove.
 */
const UUID = /^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/i;
const ISO_MOMENT =
  /^\d{4}-\d{2}-\d{2}(?:T\d{2}:\d{2}(?::\d{2}(?:\.\d+)?)?(?:Z|[+-]\d{2}:?\d{2})?)?$/;
const AMOUNT = /^-?\d+\.\d{1,3}$/;
const DIGEST = /^[0-9a-f]{64}$/;
const FIELD_NAME = /^[A-Za-z][A-Za-z0-9_]{0,63}$/;
/** A date that identifies a person. */
const IDENTIFYING_FIELD = /birth/i;

const OWN_WORDS: ReadonlySet<string> = new Set([
  ...Prisma.dmmf.datamodel.enums.flatMap((e) => e.values.map((v) => v.name)),
  ...Prisma.dmmf.datamodel.models.map((m) => m.name),
  // The words a String column is born with: 'open', 'pending', 'JOD'.
  ...Prisma.dmmf.datamodel.models.flatMap((m) =>
    m.fields.flatMap((f) =>
      f.type === 'String' && typeof f.default === 'string' && f.default !== ''
        ? [f.default]
        : [],
    ),
  ),
]);

export interface WithheldText {
  field: string;
  text: string;
}

export function mayStandInTheTrail(field: string, value: string): boolean {
  if (UUID.test(value) || DIGEST.test(value)) return true;
  if (ISO_MOMENT.test(value)) return !IDENTIFYING_FIELD.test(field);
  if (AMOUNT.test(value)) return true;
  return OWN_WORDS.has(value);
}

function walk(
  value: unknown,
  path: string,
  withheld: WithheldText[],
): Prisma.InputJsonValue | null | undefined {
  if (value === null || value === undefined) return value;
  if (typeof value === 'number' || typeof value === 'boolean') return value;
  if (typeof value === 'bigint') return Number(value);
  if (typeof value === 'string') {
    if (value === '' || mayStandInTheTrail(path, value)) return value;
    withheld.push({ field: path, text: value });
    return undefined;
  }
  if (value instanceof Date) return walk(value.toISOString(), path, withheld);
  if (Array.isArray(value)) {
    return value
      .map((v, i) => walk(v, `${path}.${i}`, withheld))
      .filter((v) => v !== undefined);
  }
  const own = value as { toJSON?: () => unknown };
  if (typeof own.toJSON === 'function') {
    return walk(own.toJSON(), path, withheld);
  }
  const out: Record<string, Prisma.InputJsonValue | null> = {};
  let unnamed = 0;
  for (const [key, inner] of Object.entries(value)) {
    // A key somebody typed is text too: `{ "سامر": 3 }`.
    const safeKey = FIELD_NAME.test(key) ? key : `field_${++unnamed}`;
    if (safeKey !== key) {
      withheld.push({
        field: `${path ? `${path}.` : ''}${safeKey}`,
        text: key,
      });
    }
    const kept = walk(inner, path ? `${path}.${safeKey}` : safeKey, withheld);
    if (kept !== undefined) out[safeKey] = kept;
  }
  return out;
}

/** `value` as it may be stored, and what was taken out of it. The names of the fields stay. */
export function withoutText(value: Prisma.InputJsonValue | undefined): {
  value: Prisma.InputJsonValue | undefined;
  withheld: WithheldText[];
} {
  if (value === undefined) return { value, withheld: [] };
  const withheld: WithheldText[] = [];
  const kept = walk(value, '', withheld);
  if (withheld.length === 0) return { value, withheld };
  const names = [...new Set(withheld.map((w) => w.field.split('.')[0]))].filter(
    (n) => n !== '',
  );
  const base =
    kept !== null && typeof kept === 'object' && !Array.isArray(kept)
      ? (kept as Prisma.InputJsonObject)
      : { ...(kept === undefined || kept === null ? {} : { value: kept }) };
  return { value: { ...base, changedFields: names }, withheld };
}

/** Every record id a value mentions: the text beside them is erased with any of them. */
export function idsIn(...values: unknown[]): string[] {
  const found = new Set<string>();
  const look = (v: unknown): void => {
    if (typeof v === 'string') {
      if (UUID.test(v)) found.add(v);
    } else if (Array.isArray(v)) v.forEach(look);
    else if (v !== null && typeof v === 'object')
      Object.values(v).forEach(look);
  };
  values.forEach(look);
  return [...found];
}

/** The stored value with its texts put back where they stood, for whoever may read the trail. */
export function withText(
  value: Prisma.JsonValue | null,
  texts: readonly WithheldText[],
): Prisma.JsonValue | null {
  if (texts.length === 0) return value;
  const root = JSON.parse(JSON.stringify(value ?? {})) as Record<
    string,
    unknown
  >;
  delete root.changedFields;
  for (const { field, text } of [...texts].sort((a, b) =>
    a.field.localeCompare(b.field, 'en', { numeric: true }),
  )) {
    const steps = field === '' ? ['value'] : field.split('.');
    let at: Record<string, unknown> | unknown[] = root;
    steps.forEach((step, i) => {
      const holder = at as Record<string, unknown>;
      if (i === steps.length - 1) {
        // A list lost the entries that were texts, so its places moved: put them at the end.
        if (Array.isArray(at)) at.push(text);
        else holder[step] = text;
        return;
      }
      if (Array.isArray(at)) {
        // An object inside a list keeps its place, because objects are never withheld whole.
        const here: unknown = at[Number(step)];
        if (typeof here !== 'object' || here === null) at.push({});
        at = (at[Number(step)] ?? at[at.length - 1]) as Record<string, unknown>;
        return;
      }
      if (typeof holder[step] !== 'object' || holder[step] === null) {
        holder[step] = /^\d+$/.test(steps[i + 1]) ? [] : {};
      }
      at = holder[step] as Record<string, unknown>;
    });
  }
  return root as Prisma.JsonValue;
}
