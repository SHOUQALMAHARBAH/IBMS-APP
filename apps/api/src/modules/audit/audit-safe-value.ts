import { Prisma } from '@ibms/db';
import {
  AUDIT_ENTITY_WORDS,
  AUDIT_FIELD_WORDS,
  AUDIT_RECORD_WORDS,
  AUDIT_VALUE_WORDS,
} from './audit-vocabulary';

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
// Under a thousand million, with no leading zero: a telephone or a national number is neither.
const AMOUNT = /^-?(?:0|[1-9]\d{0,8})\.\d{1,6}$/;
const DIGEST = /^[0-9a-f]{64}$/;
/** `customerToldOn`. One lower-case word alone may be a name, so those are listed. */
const CAMEL_CASE = /^[a-z][a-z0-9]*(?:[A-Z][a-z0-9]*)+$/;
const PERIOD = /^20\d{2}(?:-\d{2}|-Q[1-4])?$/;
/** From nine digits up, a whole number may be a telephone, an identity card or an account. */
const LONG_NUMBER = 100_000_000;
/** A date or a number that identifies a person whatever its shape, and a fingerprint of one. */
const IDENTIFYING_FIELD =
  /birth|national(?:Id|Number)|passport|phone|mobile|iban|accountN|last(?:4|Four)|fingerprint|canonicalKey|(?:Id|Number)Key$/i;
/** Rows of the shape `{ field: 'dateOfBirth', before, after }`: the name is a value beside the value. */
const FIELD_NAMING_KEY = /^(?:field|fieldName)$/;

const MODEL_NAMES: ReadonlySet<string> = new Set(
  Prisma.dmmf.datamodel.models.map((m) => m.name),
);

const FIELD_NAMES: ReadonlySet<string> = new Set([
  ...Prisma.dmmf.datamodel.models.flatMap((m) => m.fields.map((f) => f.name)),
  ...AUDIT_FIELD_WORDS,
]);

const OWN_WORDS: ReadonlySet<string> = new Set([
  ...Prisma.dmmf.datamodel.enums.flatMap((e) => e.values.map((v) => v.name)),
  ...MODEL_NAMES,
  ...AUDIT_ENTITY_WORDS,
  // The words a String column is born with: 'open', 'pending', 'JOD'.
  ...Prisma.dmmf.datamodel.models.flatMap((m) =>
    m.fields.flatMap((f) =>
      f.type === 'String' && typeof f.default === 'string' && f.default !== ''
        ? [f.default]
        : [],
    ),
  ),
]);

/** «claim.read» in the three fields a role's change is written in. Anywhere else a dotted word is an e-mail's. */
const PERMISSION_CODE = /^[a-z][a-z0-9-]*(?:\.[a-z0-9-]+)+$/;
const PERMISSION_FIELD = /^(?:permissionCodes|added|removed)$/;

export interface WithheldText {
  field: string;
  text: string;
}

/** A name typed into a field that holds one is a name, whatever word it happens to be: «Cash». */
const IDENTITY_FIELD =
  /name(?!Count)|address|e?mail|contact|recipient|^to$|^term$|phone|mobile/i;

const isOurWord = (word: string) =>
  OWN_WORDS.has(word) || AUDIT_VALUE_WORDS.has(word);
/** «dsr_access_deletion::data_protection_officer»: the deadline, and who it climbs to in lower case. */
const isOurWorkflow = (value: string) =>
  value
    .split('::')
    .every(
      (part) =>
        isOurWord(part) ||
        isOurWord(part.toUpperCase()) ||
        /^stage\d+$/.test(part),
    );

export function mayStandInTheTrail(field: string, value: string): boolean {
  // A field's own name is a value too: `{ fieldsCorrected: ['registeredAddress'] }`.
  if (UUID.test(value) || OWN_WORDS.has(value) || FIELD_NAMES.has(value))
    return true;
  const at = fieldNameOf(field);
  if (at === 'workflowName') return isOurWorkflow(value);
  if (AUDIT_VALUE_WORDS.has(value)) {
    return at === 'roleName' || !IDENTITY_FIELD.test(at);
  }
  if (PERMISSION_FIELD.test(at) && PERMISSION_CODE.test(value)) return true;
  if (IDENTIFYING_FIELD.test(field)) return false;
  return DIGEST.test(value) || ISO_MOMENT.test(value) || AMOUNT.test(value);
}

/** Is `key` the name of one of our own fields, and not a word somebody typed? */
export function isOwnFieldName(key: string): boolean {
  return (
    FIELD_NAMES.has(key) ||
    OWN_WORDS.has(key) ||
    UUID.test(key) ||
    (key.length <= 64 && CAMEL_CASE.test(key))
  );
}

/** `entityType` as it may stand: a table, or one of the kinds this code names. */
export const isOwnEntityType = (value: string): boolean =>
  MODEL_NAMES.has(value) || AUDIT_ENTITY_WORDS.has(value);

/** `entityId` as it may stand: ids, our own words and periods, joined the way the callers join them. */
export const isOwnRecordId = (value: string): boolean =>
  ISO_MOMENT.test(value) ||
  value
    .split(':')
    .every(
      (part) =>
        UUID.test(part) ||
        PERIOD.test(part) ||
        AUDIT_RECORD_WORDS.has(part) ||
        isOwnEntityType(part),
    );

/** What stands in a column that may not be empty when its value was a typed text. */
export const WITHHELD = 'withheld';

function walk(
  value: unknown,
  path: string,
  withheld: WithheldText[],
): Prisma.InputJsonValue | null | undefined {
  if (value === null || value === undefined) return value;
  if (typeof value === 'boolean') return value;
  if (typeof value === 'number' || typeof value === 'bigint') {
    // Three figures under a telling name are a count of them; four are the end of a card.
    const most = IDENTIFYING_FIELD.test(path) ? 1000 : LONG_NUMBER;
    if (Math.abs(Number(value)) < most) return Number(value);
    withheld.push({ field: path, text: String(value) });
    return undefined;
  }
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
  if (Prisma.Decimal.isDecimal(value)) {
    // An amount by its type: «125» is one here, and is a typed number anywhere else.
    if (value.abs().lt(LONG_NUMBER * 10)) return value.toString();
    withheld.push({ field: path, text: value.toString() });
    return undefined;
  }
  const own = value as { toJSON?: () => unknown };
  if (typeof own.toJSON === 'function') {
    return walk(own.toJSON(), path, withheld);
  }
  const out: Record<string, Prisma.InputJsonValue | null> = {};
  let unnamed = 0;
  const speaksOf = Object.entries(value).find(
    ([key, v]) => FIELD_NAMING_KEY.test(key) && typeof v === 'string',
  )?.[1] as string | undefined;
  for (const [key, inner] of Object.entries(value)) {
    // A key somebody typed is text too: `{ "سامر": 3 }`.
    const safeKey = isOwnFieldName(key) ? key : `field_${++unnamed}`;
    if (safeKey !== key) {
      withheld.push({
        field: `${path ? `${path}.` : ''}${safeKey}`,
        text: key,
      });
    }
    const at = path ? `${path}.${safeKey}` : safeKey;
    const kept =
      speaksOf !== undefined &&
      IDENTIFYING_FIELD.test(speaksOf) &&
      !FIELD_NAMING_KEY.test(key) &&
      typeof inner === 'string' &&
      !UUID.test(inner)
        ? void withheld.push({ field: at, text: inner })
        : walk(inner, at, withheld);
    if (kept !== undefined) out[safeKey] = kept;
  }
  return out;
}

/** The field a path ends at: `after.registeredAddress` and `note.0` are `registeredAddress` and `note`. */
export const fieldNameOf = (path: string): string =>
  path
    .split('.')
    .filter((step) => !/^\d+$/.test(step) && !/^field_\d+$/.test(step))
    .at(-1) ?? '';

/** `value` as it may be stored, and what was taken out of it. The names of the fields stay. */
export function withoutText(value: Prisma.InputJsonValue | undefined): {
  value: Prisma.InputJsonValue | undefined;
  withheld: WithheldText[];
} {
  if (value === undefined) return { value, withheld: [] };
  const withheld: WithheldText[] = [];
  const kept = walk(value, '', withheld);
  if (withheld.length === 0) return { value, withheld };
  const names = [...new Set(withheld.map((w) => fieldNameOf(w.field)))].filter(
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
