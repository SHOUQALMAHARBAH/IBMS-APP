import type { AuditAction, Prisma } from '@ibms/db';
import {
  fieldNameOf,
  isOwnFieldName,
  mayStandInTheTrail,
  withoutText,
  type WithheldText,
} from '../audit/audit-safe-value';

/**
 * WHAT AN AUDIT READER IS SHOWN OF THE TEXTS THE TRAIL NO LONGER CARRIES (decision 240/1).
 *
 * He gets nothing through the trail that he could not read at its own place. The list names the fields
 * that changed; one entry, opened on its own and itself recorded, shows what stood in them.
 */
type Codes = ReadonlySet<string>;

const DISABILITY = ['customer.disability.manage'];
const MONEY_LAUNDERING_ALERT = [
  'aml.alert.open',
  'aml.alert.close',
  'aml.escalate',
];

/** Kinds whose very link to a person is the secret: any one of these codes opens it. */
const KIND_NEEDS: Readonly<Record<string, readonly string[]>> = {
  CustomerDisability: DISABILITY,
  CustomerMedicalReport: DISABILITY,
  ReplacedMedicalReport: DISABILITY,
  TransactionMonitoringAlert: MONEY_LAUNDERING_ALERT,
  RegulatorCorrespondence: [
    'regulator-correspondence.read',
    'regulator-correspondence.record',
  ],
};

/** Art. 16/ج: a notice to the Unit is named beside nobody, whoever asks. */
const NEVER_ATTRIBUTED: ReadonlySet<string> = new Set([
  'SuspicionReport',
  'SuspicionReportEvent',
]);

const holdsOne = (codes: Codes, of: readonly string[]) =>
  of.some((code) => codes.has(code));

/** May this reader be told WHOSE record a row of this kind is? */
export const mayBeAttributed = (kind: string, codes: Codes): boolean =>
  !NEVER_ATTRIBUTED.has(kind) &&
  (!(kind in KIND_NEEDS) || holdsOne(codes, KIND_NEEDS[kind]));

const IDENTITY_NUMBER = /national(?:Id|Number)|passport|birth/i;
const IDENTITY =
  /name|address|phone|mobile|e?mail|contact|iban|account|recipient|^to$|^term$/i;
const COLLEAGUES: ReadonlySet<string> = new Set(['Employee', 'User']);

/** The code each text is read under at its own place, or null where the trail itself is that place. */
export function codeForText(kind: string, field: string): string | null {
  const ofColleague = COLLEAGUES.has(kind);
  if (IDENTITY_NUMBER.test(field)) {
    return ofColleague
      ? 'employee.national-id.reveal'
      : 'customer.national-id.reveal';
  }
  if (IDENTITY.test(field))
    return ofColleague ? 'employee.read' : 'customer.read';
  return null;
}

export type AuditShown =
  | { kind: 'TEXT' | 'WORD' | 'DATE' | 'AMOUNT'; value: string }
  | { kind: 'NUMBER'; value: number }
  | { kind: 'YES_NO'; value: boolean }
  /** There was a text: this reader may not read it, it went with the customer, or it was never kept. */
  | { kind: 'NOT_PERMITTED' | 'ERASED' | 'NOT_KEPT' };

export interface AuditChange {
  field: string;
  before: AuditShown[];
  after: AuditShown[];
}

export interface AuditTexts {
  BEFORE: WithheldText[];
  AFTER: WithheldText[];
}

const HAS_NO_CHANGES: ReadonlySet<string> = new Set([
  'READ',
  'EXPORT',
  'ENCRYPTION_KEY_USED',
] satisfies AuditAction[]);
/** The two sides of one value, written inside the after-value by the callers that keep them together. */
const SIDE_KEYS: Readonly<Record<string, 'before' | 'after'>> = {
  before: 'before',
  after: 'after',
};
const LISTS_FIELDS = /fields?(?:$|[A-Z])|^changed$/i;
const IS_LINK = /Ids?$|^id$|Key$|sha256|digest/i;

type Leaf = { path: string; value: string | number | boolean };

function leaves(value: unknown, path = ''): Leaf[] {
  if (value === null || value === undefined) return [];
  if (Array.isArray(value))
    return value.flatMap((v, i) => leaves(v, `${path}.${i}`));
  if (typeof value === 'object')
    return Object.entries(value).flatMap(([key, v]) =>
      key === 'changedFields' ? [] : leaves(v, path ? `${path}.${key}` : key),
    );
  return [{ path, value: value as string | number | boolean }];
}

/** A row written before module 11 still carries its texts: they are taken out here, on the way. */
export function split(value: Prisma.JsonValue | null): {
  kept: Prisma.JsonValue | null;
  texts: WithheldText[];
} {
  if (value === null) return { kept: null, texts: [] };
  const { value: kept, withheld } = withoutText(value as Prisma.InputJsonValue);
  return { kept: (kept ?? null) as Prisma.JsonValue | null, texts: withheld };
}

const namesListedIn = (value: Prisma.JsonValue | null): string[] => {
  const root = value as Record<string, unknown> | null;
  const listed = root && typeof root === 'object' ? root.changedFields : null;
  return Array.isArray(listed)
    ? listed.filter((n): n is string => typeof n === 'string')
    : [];
};

/** The fields one act changed, by their own names, in the order they were written. */
export function changedFieldNames(
  action: string,
  before: Prisma.JsonValue | null,
  after: Prisma.JsonValue | null,
): string[] {
  if (HAS_NO_CHANGES.has(action)) return [];
  const names = new Set<string>();
  for (const side of [before, after]) {
    for (const leaf of leaves(side)) {
      const field = fieldNameOf(leaf.path);
      if (LISTS_FIELDS.test(field) && typeof leaf.value === 'string') {
        if (isOwnFieldName(leaf.value)) names.add(leaf.value);
      } else if (field !== '' && !(field in SIDE_KEYS) && !IS_LINK.test(field))
        names.add(field);
    }
    namesListedIn(side).forEach((n) => names.add(n));
  }
  const same = unchanged(before, after);
  return [...names].filter((n) => !same.has(n) && isOwnFieldName(n));
}

/** What stands on both sides with one value did not change. */
function unchanged(
  before: Prisma.JsonValue | null,
  after: Prisma.JsonValue | null,
): Set<string> {
  if (before === null || after === null) return new Set();
  const was = new Map(leaves(before).map((l) => [l.path, l.value]));
  return new Set(
    leaves(after)
      .filter((l) => was.has(l.path) && was.get(l.path) === l.value)
      .map((l) => fieldNameOf(l.path)),
  );
}

const DATE = /^\d{4}-\d{2}-\d{2}/;
const AMOUNT = /^-?\d+(?:\.\d+)?$/;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-/i;

/** Names one of our own screens: it says nothing about the record. */
const OUR_SCREEN: ReadonlySet<string> = new Set(['view', 'surface']);

function shownOf({ value, path }: Leaf): AuditShown | null {
  if (OUR_SCREEN.has(fieldNameOf(path))) return null;
  if (typeof value === 'boolean') return { kind: 'YES_NO', value };
  if (typeof value === 'number') return { kind: 'NUMBER', value };
  if (value === '' || UUID.test(value) || IS_LINK.test(fieldNameOf(path)))
    return null;
  if (DATE.test(value)) return { kind: 'DATE', value };
  if (AMOUNT.test(value)) return { kind: 'AMOUNT', value };
  return mayStandInTheTrail('', value) ? { kind: 'WORD', value } : null;
}

/** One entry in full: every field it touched, before and after, as far as this reader may read. */
export function changesOf(
  row: {
    action: string;
    entityType: string;
    beforeValue: Prisma.JsonValue | null;
    afterValue: Prisma.JsonValue | null;
  },
  vault: AuditTexts,
  reader: { codes: Codes; erased: boolean },
): { changes: AuditChange[]; opened: string[] } {
  const byField = new Map<string, AuditChange>();
  const opened = new Set<string>();
  const put = (side: 'before' | 'after', path: string, shown: AuditShown) => {
    const steps = path.split('.');
    const inner = steps.map((s) => SIDE_KEYS[s]).find((s) => s !== undefined);
    const field = fieldNameOf(steps.filter((s) => !(s in SIDE_KEYS)).join('.'));
    if (!isOwnFieldName(field)) return;
    const change = byField.get(field) ?? { field, before: [], after: [] };
    change[inner ?? side].push(shown);
    byField.set(field, change);
  };
  for (const [side, value, kept] of [
    ['before', row.beforeValue, vault.BEFORE],
    ['after', row.afterValue, vault.AFTER],
  ] as const) {
    const own =
      row.action === 'ENCRYPTION_KEY_USED'
        ? { kept: null, texts: [] }
        : split(value);
    for (const leaf of leaves(own.kept)) {
      const shown = shownOf(leaf);
      if (shown) put(side, leaf.path, shown);
    }
    const texts = [...own.texts, ...kept];
    for (const { field: path, text } of texts) {
      const field = fieldNameOf(path);
      const code = codeForText(row.entityType, field);
      if (reader.erased) put(side, path, { kind: 'ERASED' });
      else if (
        !mayBeAttributed(row.entityType, reader.codes) ||
        (code !== null && !reader.codes.has(code))
      )
        put(side, path, { kind: 'NOT_PERMITTED' });
      else {
        put(
          side,
          path,
          // A row written before this word was known as ours keeps it in the vault.
          mayStandInTheTrail(path, text)
            ? { kind: 'WORD', value: text }
            : { kind: 'TEXT', value: text },
        );
        opened.add(field);
      }
    }
    const have = new Set(texts.map((t) => fieldNameOf(t.field)));
    for (const name of namesListedIn(value)) {
      if (!have.has(name))
        put(side, name, { kind: reader.erased ? 'ERASED' : 'NOT_KEPT' });
    }
  }
  return {
    changes: [...byField.values()].filter(
      (c) =>
        c.before.length === 0 ||
        c.before.some((b) => !('value' in b)) ||
        JSON.stringify(c.before) !== JSON.stringify(c.after),
    ),
    opened: [...opened].filter(isOwnFieldName),
  };
}
