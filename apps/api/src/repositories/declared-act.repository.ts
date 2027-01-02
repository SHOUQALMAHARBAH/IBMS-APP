import { Injectable } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import type { DeclaredAct, DeclaredActSite } from '@prisma/client';

import { PrismaService } from '../prisma/prisma.service';

/** Everything a declared act records. Every field is REQUIRED except the network address, which is
 *  nullable because a request can genuinely arrive without a resolvable one — see
 *  `clientIpForRecord`, which returns NULL rather than the string `'unknown'` for exactly that. */
export interface CreateDeclaredActInput {
  site: DeclaredActSite;
  articleRef: string;
  articleTextShown: string;
  acknowledgementTextShown: string;
  responsibilitySentence: string;
  reason: string;
  permissionCode: string;
  entity: string;
  entityId: string;
  transactionRef: string;
  actorUserId: string;
  actorNameShown: string;
  networkAddress: string | null;
}

/** A declaration still to be tied to its record: written in that record's own transaction. */
export type DeclaredActRow = Omit<
  CreateDeclaredActInput,
  'entity' | 'entityId' | 'transactionRef'
>;

/**
 * THE DECLARED-ACT RECORD — module-1 paper §٨, OWNER DECISION 126.
 *
 * ## THERE IS NO `update`, NO `delete`, AND THAT IS NOT AN OVERSIGHT
 *
 * Element 7: «السجلُّ إضافةٌ فقط: لا يُحذَف ولا يُعدَّل بأيِّ صلاحية». Two BEFORE triggers in
 * migration `20261217100000` refuse UPDATE and DELETE at the database, under every permission,
 * including the owner's — so a method here would fail at runtime rather than compile-time. Not
 * writing one is the weaker half of that guarantee; the triggers are the real one. Both exist
 * because a reader of this file should not have to find the migration to learn the rule.
 *
 * `organizationId` is deliberately absent from the input: it carries
 * `DEFAULT current_setting('app.current_org_id', true)` and `tenantScopeExtension` supplies it.
 * Passing it by hand would be a second answer to which office is acting.
 */
@Injectable()
export class DeclaredActRepository {
  constructor(private readonly prisma: PrismaService) {}

  create(input: CreateDeclaredActInput): Promise<DeclaredAct> {
    return this.prisma.client.declaredAct.create({ data: input });
  }

  /** Every declaration on one record, newest first — element 5's *«والسجلُّ المتعلّق»*, so the act
   *  can be shown ON the record and not only in the office's compliance report. */
  findForRecord(entity: string, entityId: string): Promise<DeclaredAct[]> {
    return this.prisma.client.declaredAct.findMany({
      where: { entity, entityId },
      orderBy: { actedAt: 'desc' },
    });
  }

  /**
   * 🔴 «دفتر الإقرارات» — THE REGISTER FOR INSPECTION. Element 8's first half, and the module-1
   * paper's screen 2: *«سجلُّ الأفعالِ المُعلَنة — للتفتيش، بتصفيةٍ بالتاريخِ والموظفِ والمادّة»*.
   *
   * Decision 173 row 15 names the six columns the screen shows: «التاريخ» · «الموظف» ·
   * «الإجراء» · «المادة» · «السبب المكتوب» · «الإقرار». Every one is a column on this table, so
   * this read needs no join at all — which is the shape element 4 bought by storing the shown
   * texts verbatim on the act.
   *
   * ## ⚠️ THREE FILTERS, AND THE DATE ONE IS A HALF-OPEN RANGE
   *
   * `from` is inclusive and `to` is EXCLUSIVE of the day after it, resolved by the caller. A `lte`
   * on a `DateTime` column would silently exclude everything that happened after midnight on the
   * last day — the class of error that makes a register look complete and lose a day, and the
   * reason `to` is documented as the exclusive bound rather than left to a reader's assumption.
   *
   * ## ⛔ AND IT IS TENANT-SCOPED LIKE EVERY OTHER READ HERE
   *
   * `organizationId` carries the tenant default and `tenantScopeExtension` filters on it, so this
   * answers THIS office's register and no other. The provider's half of element 8 is
   * `countBySite()` below, which is counts and never rows — and the two are separate methods for
   * exactly that reason rather than one method with a flag.
   *
   * ⚠️ A BOUND, STATED. `take` caps the page, and the COUNT beside it is unbounded — so an
   * inspector is told the true total and shown a page of it, rather than a trimmed list that reads
   * as the whole register. `check:absence`'s own lesson about a silent cap.
   */
  async findForOffice(input: {
    from?: Date;
    toExclusive?: Date;
    actorUserId?: string;
    articleRef?: string;
    skip: number;
    take: number;
  }): Promise<{ rows: DeclaredAct[]; total: number }> {
    const where = {
      ...(input.from !== undefined || input.toExclusive !== undefined
        ? {
            actedAt: {
              ...(input.from !== undefined ? { gte: input.from } : {}),
              ...(input.toExclusive !== undefined
                ? { lt: input.toExclusive }
                : {}),
            },
          }
        : {}),
      ...(input.actorUserId !== undefined
        ? { actorUserId: input.actorUserId }
        : {}),
      ...(input.articleRef !== undefined
        ? { articleRef: input.articleRef }
        : {}),
    };
    const [rows, total] = await Promise.all([
      this.prisma.client.declaredAct.findMany({
        where,
        orderBy: { actedAt: 'desc' },
        skip: input.skip,
        take: input.take,
      }),
      this.prisma.client.declaredAct.count({ where }),
    ]);
    return { rows, total };
  }

  /**
   * THE DISTINCT ARTICLES THIS OFFICE HAS EVER DECLARED UNDER — the filter's own options.
   *
   * ⛔ NOT the seven `DeclaredActSite` members, and the difference matters on a real screen: a
   * filter offering all seven when the office has declared under one teaches an inspector that six
   * of its options return nothing. Decision 170 ruling 3's shape — a picker shows what the screen
   * can actually answer for.
   */
  /**
   * OWNER DECISION 139/2 — the exemptions «at the customer's request» that no message proves yet,
   * shown beside the register until the message is attached. By the request's own number.
   */
  async exemptionsWithoutEvidence(): Promise<
    { rfqId: string; requestNumber: string; recordedAt: Date }[]
  > {
    const rows = await this.prisma.client.rfqArticle15DExemption.findMany({
      where: {
        exemption: 'AT_CUSTOMER_REQUEST',
        evidenceCommunicationLogId: null,
      },
      select: {
        rfqId: true,
        recordedAt: true,
        rfq: { select: { requestNumber: true } },
      },
      orderBy: { recordedAt: 'asc' },
    });
    return rows.map((r) => ({
      rfqId: r.rfqId,
      requestNumber: r.rfq.requestNumber,
      recordedAt: r.recordedAt,
    }));
  }

  async articlesDeclared(): Promise<string[]> {
    const rows = await this.prisma.client.declaredAct.groupBy({
      by: ['articleRef'],
      orderBy: { articleRef: 'asc' },
    });
    return rows.map((r) => r.articleRef);
  }

  /**
   * 🔴 OWNER DECISION 173 ROW 21 — «في هذه الفترة: {العدد} إقراراً على {العدد} إجراء.»
   *
   * THE SECOND FIGURE: how many distinct ACTS the declarations in this period attach to.
   *
   * ## WHAT «إجراء» IS TAKEN TO MEAN, AND THE READING SHE DID NOT DEFINE
   *
   * Her sentence puts two counts side by side and names neither precisely. Three readings were
   * available and only one is both meaningful and buildable:
   *
   *  1. **Declarations over the acts they attach to** — N rows against M distinct
   *     `(entity, entityId)` pairs. BUILT. One act can need more than one declaration (a quote
   *     request can be both under-three-insurers and placed by understaffed cover), so N ≥ M and
   *     the two figures are genuinely different numbers. This is what «{العدد} إقراراً على
   *     {العدد} إجراء» most naturally says.
   *  2. **Declarations over all acts that COULD have needed one** — UNBUILDABLE, and worth
   *     recording as refused rather than approximated. Nothing records an act that did NOT need a
   *     declaration: decision 126's window only fires when the condition holds, so there is no row
   *     for the compliant case. A denominator would have to be invented.
   *  3. **Declarations over every transaction of any kind in the period** — buildable and
   *     meaningless: it would divide compliance declarations by policy issuances, two populations
   *     with no relation.
   *
   * ⟶ Reading 1, and it is REPORTED in the batch report as a reading rather than a certainty.
   *
   * ## AND IT TAKES THE SCREEN'S OWN FILTERS, which is what makes «في هذه الفترة» true
   *
   * The same `where` the register's page is built from — so the two figures and the rows beneath
   * them describe one set. A total computed over a different period from the rows shown would be a
   * sentence about a set the reader cannot see.
   *
   * ⚠️ RAW SQL, BECAUSE `COUNT(DISTINCT (a, b))` HAS NO PRISMA FORM. `groupBy` over the pair would
   * return every group to be counted in JavaScript, which is a result set of unbounded size for a
   * figure that is one integer.
   *
   * ⛔ AND TENANCY IS NOT HAND-WRITTEN HERE. `DeclaredAct` carries
   * `DeclaredAct_tenant_isolation` with FORCE ROW LEVEL SECURITY (verified on dev, 2 December
   * 2026), and `ibms_app` is neither the table owner nor a member of any role — so the policy
   * applies to a `$queryRaw` exactly as it does to a `findMany`, which
   * `customer.repository.ts` records as MEASURED. An explicit `organizationId` here would be a
   * second answer to «whose declarations are these».
   */
  async countDistinctActs(input: {
    from?: Date;
    toExclusive?: Date;
    actorUserId?: string;
    articleRef?: string;
  }): Promise<number> {
    const clauses: Prisma.Sql[] = [];
    if (input.from !== undefined) {
      clauses.push(Prisma.sql`"actedAt" >= ${input.from}`);
    }
    if (input.toExclusive !== undefined) {
      clauses.push(Prisma.sql`"actedAt" < ${input.toExclusive}`);
    }
    if (input.actorUserId !== undefined) {
      clauses.push(Prisma.sql`"actorUserId" = ${input.actorUserId}`);
    }
    if (input.articleRef !== undefined) {
      clauses.push(Prisma.sql`"articleRef" = ${input.articleRef}`);
    }
    // `Prisma.empty` rather than `1=1` when nothing is filtered — the whole register, which is the
    // screen's default state and must report the whole total.
    const where =
      clauses.length === 0
        ? Prisma.empty
        : Prisma.sql`WHERE ${Prisma.join(clauses, ' AND ')}`;
    const rows = await this.prisma.client.$queryRaw<{ n: bigint }[]>`
      SELECT COUNT(DISTINCT ("entity", "entityId")) AS n FROM "DeclaredAct" ${where}
    `;
    // `COUNT` comes back as a bigint, which `JSON.stringify` throws on — the recorded shape for
    // every raw count in this repository.
    return Number(rows[0]?.n ?? 0);
  }

  /**
   * ELEMENT 8's TWO READINGS, from one table.
   *
   * «يظهر في تقريرِ امتثالِ المكتبِ مفصَّلاً، وعند المزوّدِ رقماً مجمَّعاً فقط» — detailed in the
   * office's own compliance report, and at the provider an AGGREGATE NUMBER ONLY. This is the
   * aggregate half: counts per site, never rows. The provider surface that consumes it is NOT in
   * this batch (message 36 §3 is server and database only), and the method is written now because
   * the shape of the answer is what element 8 constrains — a provider endpoint that could return
   * rows would be the wrong shape however carefully it was then filtered.
   */
  async countBySite(): Promise<{ site: DeclaredActSite; count: number }[]> {
    const grouped = await this.prisma.client.declaredAct.groupBy({
      by: ['site'],
      _count: { _all: true },
    });
    return grouped.map((row) => ({ site: row.site, count: row._count._all }));
  }
}
