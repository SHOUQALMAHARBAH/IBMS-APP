import { Prisma } from '@ibms/db';

/**
 * ط١٧٨ (owner decision 253) — WHAT AN EMPLOYEE HAS IN HAND FOR A COLLEAGUE WHO IS AWAY.
 *
 * ⛔ It gives no permission. Every route still asks for the code it asks for; what changes is only whose records «his
 * own» means, from one day to another. Every act stays in the name of who did it, so a maker and a checker are still
 * read from the two people who acted. It reaches one step: work handed to A is not passed on by A's own absence.
 */
export const HANDED_KINDS = [
  'customers',
  'leads',
  'claims',
  'complaints',
  'serviceRequests',
] as const;
export type HandedKind = (typeof HANDED_KINDS)[number];

export interface WorkCover {
  /** Colleagues who handed over everything. */
  everythingOf: readonly string[];
  /** Of those, the ones whose work he took himself: nobody else wrote that they are away. */
  takenByHimself?: readonly string[];
  /** Records handed one by one. */
  records: Readonly<Partial<Record<HandedKind, readonly string[]>>>;
}

interface Actor {
  id: string;
  covers?: WorkCover;
}

/** His own id, or his and his absent colleagues' with the records he was handed. Null is the whole book. */
export type WorkScope =
  string | { users: readonly string[]; records: readonly string[] };

export function workScope(actor: Actor, kind: HandedKind): WorkScope {
  const records = actor.covers?.records[kind] ?? [];
  const others = actor.covers?.everythingOf ?? [];
  if (records.length === 0 && others.length === 0) return actor.id;
  return { users: [actor.id, ...others], records };
}

/** Whose work is his today, where a record names a person and has no kind of its own. */
export function peopleHeStandsFor(actor: Actor): string[] {
  return [actor.id, ...(actor.covers?.everythingOf ?? [])];
}

export function isInHand(
  actor: Actor,
  kind: HandedKind,
  record: { id: string | null; userId: string | null },
): boolean {
  return (
    record.userId === actor.id ||
    (record.userId !== null &&
      (actor.covers?.everythingOf.includes(record.userId) ?? false)) ||
    (record.id !== null &&
      (actor.covers?.records[kind]?.includes(record.id) ?? false))
  );
}

/** The same in a query, over a table whose column `field` names the employee. */
export function heldWhere<F extends string>(
  scope: WorkScope | null | undefined,
  field: F,
): Partial<Record<F, string>> & { AND?: object[] } {
  if (scope === null || scope === undefined) return {};
  if (typeof scope === 'string') {
    return { [field]: scope } as Partial<Record<F, string>>;
  }
  return {
    AND: [
      {
        OR: [
          { [field]: { in: [...scope.users] } },
          ...(scope.records.length > 0
            ? [{ id: { in: [...scope.records] } }]
            : []),
        ],
      },
    ],
  } as Partial<Record<F, string>> & { AND: object[] };
}

/** A customer, or a lead, by who answers for him. */
export const ownedBy = (scope: WorkScope | null | undefined) =>
  heldWhere(scope, 'ownerUserId');

/** The same for a query written by hand; `row` is the table's alias in it. */
export function ownedBySql(scope: WorkScope | null, row: string): Prisma.Sql {
  if (scope === null) return Prisma.empty;
  const users = typeof scope === 'string' ? [scope] : scope.users;
  const records = typeof scope === 'string' ? [] : scope.records;
  const t = Prisma.raw(row);
  return records.length === 0
    ? Prisma.sql`AND ${t}."ownerUserId" IN (${Prisma.join(users)})`
    : Prisma.sql`AND (${t}."ownerUserId" IN (${Prisma.join(users)}) OR ${t}."id" IN (${Prisma.join(records)}))`;
}
