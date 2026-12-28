import { Prisma } from '@ibms/db';

/**
 * WHICH CUSTOMER A RECORD BELONGS TO — from its kind and its id alone, read off the schema.
 *
 * Two readers need it and neither may keep a list by hand. The trail's texts are erased with their
 * customer, so a text whose caller forgot to name him has to find him here; and the audit screen says
 * «العميل رقم 50» beside an act on his claim's paper. A table added next month is reached by the foreign
 * key it is born with.
 */

/** A walk up the foreign keys stops at these: a colleague or an insurer is not somebody's customer. */
const NOT_ON_THE_WAY: ReadonlySet<string> = new Set([
  'Branch',
  'Department',
  'Document',
  'Employee',
  'Insurer',
  'InsurerMaster',
  'Organization',
  'Role',
  'User',
  'Vendor',
]);

const MODELS = new Map(Prisma.dmmf.datamodel.models.map((m) => [m.name, m]));

/** One step up: the relation field, its foreign key, and the table it leads to. */
export interface StepUp {
  field: string;
  fk: string;
  to: string;
}

/** They point at a customer they were compared with, not at one they belong to. */
const COMPARED_WITH: ReadonlySet<string> = new Set([
  'DuplicateNameWarning',
  'LegacyImportIssue',
]);

/** The shortest way of required steps; a step that may be empty is taken only where there is no other. */
const wayFrom = (model: string): StepUp[] | null =>
  shortest(model, true) ?? shortest(model, false);

function shortest(model: string, requiredOnly: boolean): StepUp[] | null {
  if (model === 'Customer') return [];
  const seen = new Set([model]);
  let edge: { at: string; way: StepUp[] }[] = [{ at: model, way: [] }];
  while (edge.length > 0) {
    const next: typeof edge = [];
    for (const { at, way } of edge) {
      const steps = (MODELS.get(at)?.fields ?? [])
        .filter(
          (f) =>
            f.relationFromFields?.length === 1 &&
            (f.isRequired || !requiredOnly),
        )
        .map((f) => ({
          field: f.name,
          fk: f.relationFromFields![0],
          to: f.type,
        }));
      const home = steps.find((s) => s.to === 'Customer');
      if (home) return [...way, home];
      for (const step of steps) {
        if (NOT_ON_THE_WAY.has(step.to) || seen.has(step.to)) continue;
        seen.add(step.to);
        next.push({ at: step.to, way: [...way, step] });
      }
    }
    edge = next;
  }
  return null;
}

/** Every table that belongs to a customer, with the way up to him. `Customer` itself is not among them. */
export const WAY_TO_CUSTOMER: ReadonlyMap<string, readonly StepUp[]> = new Map(
  [...MODELS.keys()].flatMap((name) => {
    const way =
      name === 'Customer' || COMPARED_WITH.has(name) ? null : wayFrom(name);
    return way ? [[name, way] as const] : [];
  }),
);

type Reader = {
  $queryRaw: <T>(query: Prisma.Sql) => Promise<T>;
};

/** `SELECT id, customerId` of one table for these ids, joined up the way. Every name is the schema's own. */
function customerOf(model: string, ids: readonly string[]): Prisma.Sql | null {
  if (model === 'Customer') {
    return Prisma.sql`SELECT "id", "id" AS "customerId" FROM "Customer" WHERE "id" = ANY (${[...ids]}::text[])`;
  }
  // Before he was a customer, and only once he is one.
  if (model === 'Prospect') {
    return Prisma.sql`SELECT "prospectId" AS "id", "id" AS "customerId" FROM "Customer" WHERE "prospectId" = ANY (${[...ids]}::text[])`;
  }
  if (model === 'Lead') {
    return Prisma.sql`SELECT p."leadId" AS "id", c."id" AS "customerId" FROM "Customer" c JOIN "Prospect" p ON p."id" = c."prospectId" WHERE p."leadId" = ANY (${[...ids]}::text[])`;
  }
  const way = WAY_TO_CUSTOMER.get(model);
  if (!way) return null;
  const { joins, holder } = joinsUp(way);
  return Prisma.sql`SELECT t0."id", ${Prisma.raw(holder)} AS "customerId" FROM ${Prisma.raw(`"${model}" t0 ${joins}`)} WHERE t0."id" = ANY (${[...ids]}::text[]) AND ${Prisma.raw(holder)} IS NOT NULL`;
}

function joinsUp(way: readonly StepUp[]): { joins: string; holder: string } {
  const joins = way
    .slice(0, -1)
    .map(
      (step, i) =>
        `JOIN "${step.to}" t${i + 1} ON t${i + 1}."id" = t${i}."${step.fk}"`,
    )
    .join(' ');
  return { joins, holder: `t${way.length - 1}."${way.at(-1)!.fk}"` };
}

/** The customer behind each record, by `kind:id`. A record of nobody is not among the answers. */
export async function customersOfRecords(
  client: Reader,
  records: readonly { entityType: string; entityId: string }[],
): Promise<Map<string, string>> {
  const byKind = new Map<string, Set<string>>();
  for (const { entityType, entityId } of records) {
    byKind.set(entityType, (byKind.get(entityType) ?? new Set()).add(entityId));
  }
  const out = new Map<string, string>();
  for (const [kind, ids] of byKind) {
    const query = customerOf(kind, [...ids]);
    if (!query) continue;
    const rows =
      await client.$queryRaw<{ id: string; customerId: string }[]>(query);
    for (const row of rows) out.set(`${kind}:${row.id}`, row.customerId);
  }
  return out;
}

/**
 * Every record of one customer, for «العميل رقم 50» as a filter. One statement, a branch per table that
 * hangs on him; `kinds` narrows it to what this reader may be shown beside his name.
 */
export async function recordsOfCustomer(
  client: Reader,
  customerId: string,
  shown: (kind: string) => boolean,
): Promise<{ entityType: string; ids: string[] }[]> {
  const branches = [...WAY_TO_CUSTOMER]
    .filter(([kind]) => shown(kind))
    .map(([kind, way]) => {
      const { joins, holder } = joinsUp(way);
      return Prisma.sql`SELECT ${kind}::text AS "entityType", t0."id" FROM ${Prisma.raw(`"${kind}" t0 ${joins}`)} WHERE ${Prisma.raw(holder)} = ${customerId}`;
    });
  const rows = await client.$queryRaw<{ entityType: string; id: string }[]>(
    Prisma.sql`${Prisma.join(branches, ' UNION ALL ')}
      UNION ALL SELECT 'Prospect', "prospectId" FROM "Customer" WHERE "id" = ${customerId} AND "prospectId" IS NOT NULL
      UNION ALL SELECT 'Lead', p."leadId" FROM "Customer" c JOIN "Prospect" p ON p."id" = c."prospectId" WHERE c."id" = ${customerId} AND p."leadId" IS NOT NULL`,
  );
  const byKind = new Map<string, string[]>([['Customer', [customerId]]]);
  for (const { entityType, id } of rows) {
    const ids = byKind.get(entityType);
    if (ids) ids.push(id);
    else byKind.set(entityType, [id]);
  }
  return [...byKind].map(([entityType, ids]) => ({ entityType, ids }));
}
