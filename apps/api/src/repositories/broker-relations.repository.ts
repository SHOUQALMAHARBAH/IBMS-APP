import { type WorkScope, ownedBy } from '../common/work-cover';
import { INSURANCE_LINE_NAME_INCLUDE } from './insurance-line-names';
import { Injectable } from '@nestjs/common';
import type {
  BrokerArrivalCompanyAnswer,
  LicenseWindDownArrangementKind,
  Prisma,
} from '@ibms/db';
import type { MoneyTx } from './money-paper';
import { PrismaService } from '../prisma/prisma.service';
import { stoppedLines } from './reference-row.repository';
import { storeUploadedFile } from './document.repository';
import { INSURER_IDENTITY_SELECT } from './insurer-identity';

type InsurerIdentityRow = Prisma.InsurerGetPayload<{
  select: typeof INSURER_IDENTITY_SELECT;
}>;

export interface StoredFileInput {
  fileName: string;
  contentType: string;
  bytes: Buffer;
}

/** One line of insurance: the platform's catalogue row, or the office's own addition. */
export interface LineRef {
  insuranceLineId: string | null;
  officeInsuranceLineId: string | null;
}

const LINE_NAMES = {
  insuranceLine: { select: { id: true, nameAr: true, nameEn: true } },
  officeInsuranceLine: { select: { id: true, nameAr: true, nameEn: true } },
} as const;

const DOCUMENT_NAME = { select: { id: true, fileName: true } } as const;
const CUSTOMER_NAME = {
  select: { id: true, legalName: true, ownerUserId: true },
} as const;

const ARRIVAL_INCLUDE = {
  customer: CUSTOMER_NAME,
  insurer: { select: INSURER_IDENTITY_SELECT },
  authorizationDocument: DOCUMENT_NAME,
  lines: { include: LINE_NAMES },
} satisfies Prisma.BrokerArrivalInclude;

const HELD_INCLUDE = {
  customer: CUSTOMER_NAME,
  insurer: { select: INSURER_IDENTITY_SELECT },
  ...LINE_NAMES,
} satisfies Prisma.PolicyHeldThroughAnotherBrokerInclude;

const DEPARTURE_INCLUDE = {
  customer: CUSTOMER_NAME,
  document: DOCUMENT_NAME,
  lines: { include: LINE_NAMES },
} satisfies Prisma.CustomerDepartureInclude;

const APPOINTMENT_INCLUDE = {
  customer: CUSTOMER_NAME,
  document: DOCUMENT_NAME,
  lines: { include: LINE_NAMES },
} satisfies Prisma.SoleBrokerAppointmentInclude;

const CO_BROKERAGE_INCLUDE = {
  customer: CUSTOMER_NAME,
  insurer: { select: INSURER_IDENTITY_SELECT },
  customerConsentDocument: DOCUMENT_NAME,
  insurerConsentDocument: DOCUMENT_NAME,
  agreementDocument: DOCUMENT_NAME,
  partner: { select: { id: true, name: true, taxNumber: true } },
  // MODULE 13 part 2 — the policies whose commission it shares now.
  splits: {
    where: { replacedAt: null },
    orderBy: [{ recordedAt: 'asc' }, { id: 'asc' }],
    select: {
      id: true,
      governsFrom: true,
      policy: {
        select: { id: true, policyNumber: true, status: true, issuedOn: true },
      },
    },
  },
} satisfies Prisma.CoBrokerageAgreementInclude;

export type ArrivalRow = Prisma.BrokerArrivalGetPayload<{
  include: typeof ARRIVAL_INCLUDE;
}>;
export type HeldPolicyRow = Prisma.PolicyHeldThroughAnotherBrokerGetPayload<{
  include: typeof HELD_INCLUDE;
}>;
export type DepartureRow = Prisma.CustomerDepartureGetPayload<{
  include: typeof DEPARTURE_INCLUDE;
}>;
export type AppointmentRow = Prisma.SoleBrokerAppointmentGetPayload<{
  include: typeof APPOINTMENT_INCLUDE;
}>;
export type CoBrokerageRow = Prisma.CoBrokerageAgreementGetPayload<{
  include: typeof CO_BROKERAGE_INCLUDE;
}>;

const WIND_DOWN_POLICY_SELECT = {
  id: true,
  policyNumber: true,
  insuranceLine: true,
  ...INSURANCE_LINE_NAME_INCLUDE,
  expiryDate: true,
  inceptionDate: true,
  status: true,
  customer: CUSTOMER_NAME,
  insurer: { select: INSURER_IDENTITY_SELECT },
  windDownArrangements: {
    orderBy: { recordedAt: 'desc' },
    take: 1,
    include: { customerConsentDocument: DOCUMENT_NAME },
  },
} satisfies Prisma.PolicySelect;

export type WindDownPolicyRow = Prisma.PolicyGetPayload<{
  select: typeof WIND_DOWN_POLICY_SELECT;
}>;

/** The three columns of the latest arrangement that decide whether anything is still owed. */
const WIND_DOWN_SCAN_SELECT = {
  id: true,
  windDownArrangements: {
    orderBy: { recordedAt: 'desc' },
    take: 1,
    select: {
      kind: true,
      customerConsentDocumentId: true,
      insurerToldOn: true,
    },
  },
} satisfies Prisma.PolicySelect;

export type WindDownScanRow = Prisma.PolicyGetPayload<{
  select: typeof WIND_DOWN_SCAN_SELECT;
}>;

/**
 * MODULE 13 LEFTOVER 4 — what a list of this module is narrowed by, ALL of it in the query.
 *
 * 🔴 The reader's visibility was applied in memory, after a read capped at 500 rows: the cap
 * decided what a reader could not see, and a page cut from the filtered rows could not be counted.
 * It is part of the `where` now, exactly as `/policies` does it (`buildPolicyListWhere`), so the
 * page and its count are of the rows this reader may see.
 */
export interface BrokerListFilter {
  /** `null` = this reader reaches every customer of the office. Otherwise only the customers
   * owned by this user id — the same answer `isCustomerVisibleTo` gives, one row at a time. */
  ownerUserId: WorkScope | null;
  customerId?: string;
  /** Matched against the customer's name. `Customer` holds one name column, `legalName`. */
  search?: string;
}

export interface PageWindow {
  take: number;
  skip: number;
}

export function buildBrokerListWhere(filter: BrokerListFilter): {
  customerId?: string;
  customer?: Prisma.CustomerWhereInput;
} {
  const where: { customerId?: string; customer?: Prisma.CustomerWhereInput } =
    {};
  if (filter.customerId) where.customerId = filter.customerId;
  const customer: Prisma.CustomerWhereInput = ownedBy(filter.ownerUserId);
  if (filter.search) {
    customer.legalName = { contains: filter.search, mode: 'insensitive' };
  }
  if (Object.keys(customer).length > 0) where.customer = customer;
  return where;
}

/**
 * «Nothing is missing» of a co-brokerage agreement, as the database can answer it: the other
 * broker's licence number and its expiry date, and the three papers. It is the same four
 * conditions `coBrokerageView` counts — a licence number is stored trimmed, so an empty one is
 * the only blank there is.
 */
const CO_BROKERAGE_COMPLETE = {
  AND: [
    { otherBrokerLicenseNumber: { not: null } },
    { otherBrokerLicenseNumber: { not: '' } },
    { otherBrokerLicenseExpiresOn: { not: null } },
    { customerConsentDocumentId: { not: null } },
    { insurerConsentDocumentId: { not: null } },
    { agreementDocumentId: { not: null } },
  ],
} satisfies Prisma.CoBrokerageAgreementWhereInput;

export function buildCoBrokerageWhere(
  filter: BrokerListFilter,
  state?: 'incomplete' | 'complete',
): Prisma.CoBrokerageAgreementWhereInput {
  const where: Prisma.CoBrokerageAgreementWhereInput =
    buildBrokerListWhere(filter);
  if (state === 'complete') return { ...where, ...CO_BROKERAGE_COMPLETE };
  if (state === 'incomplete') return { ...where, NOT: CO_BROKERAGE_COMPLETE };
  return where;
}

function windDownWhere(since: Date, search?: string): Prisma.PolicyWhereInput {
  return {
    discardedAt: null,
    status: { notIn: ['CANCELLED', 'PLACEMENT_CONFIRMED'] },
    createdAt: { lt: since },
    OR: [{ expiryDate: null }, { expiryDate: { gte: since } }],
    ...(search
      ? { customer: { legalName: { contains: search, mode: 'insensitive' } } }
      : {}),
  };
}

/** A paper was deleted between being read and being attached. */
export class PaperGoneError extends Error {}

/** A licence number that is another partner's, on an agreement a policy is issued under. */
export class AnotherPartnerError extends Error {}

/**
 * MODULE 13 part 1 — the rows of a customer's move between brokers, of a co-brokerage agreement
 * and of a licence wind-down.
 *
 * Every table read here is an ordinary tenant table of ONE office (owner decision 224/1): the
 * tenant scope answers each query, and no method takes or returns another office's id.
 */
interface PartnerNamed {
  partnerId?: string;
  name: string;
  licenseNumber: string | null;
  byUserId: string;
}

@Injectable()
export class BrokerRelationsRepository {
  constructor(private readonly prisma: PrismaService) {}

  /** Which of these lines the provider has stopped. */
  stoppedLines(ids: readonly (string | null | undefined)[]) {
    return stoppedLines(this.prisma.client, ids);
  }

  // ─── What a record must name ─────────────────────────────────────────────────────────────

  findCustomer(id: string) {
    return this.prisma.client.customer.findUnique({
      where: { id },
      select: { id: true, legalName: true, ownerUserId: true },
    });
  }

  async insurerExists(id: string): Promise<boolean> {
    return (await this.prisma.client.insurer.count({ where: { id } })) === 1;
  }

  /**
   * What a recording form chooses from: every line the office may name and every active
   * company in its own list. Sent with the list itself, so the form needs no second permission
   * to be filled — the routes that list lines and companies have readers of their own.
   */
  async choices(): Promise<{
    lines: { id: string; nameAr: string; nameEn: string }[];
    insurers: { id: string; identity: InsurerIdentityRow }[];
  }> {
    const names = { id: true, nameAr: true, nameEn: true } as const;
    const [platform, office, insurers] = await Promise.all([
      this.prisma.client.insuranceLine.findMany({
        where: { isActive: true },
        select: names,
        orderBy: { nameAr: 'asc' },
      }),
      this.prisma.client.officeInsuranceLine.findMany({
        select: names,
        orderBy: { nameAr: 'asc' },
      }),
      this.prisma.client.insurer.findMany({
        where: { isActive: true },
        select: INSURER_IDENTITY_SELECT,
        take: 500,
      }),
    ]);
    return {
      lines: [...platform, ...office],
      insurers: insurers.map((row) => ({ id: row.id, identity: row })),
    };
  }

  /** Which of the named lines exist — platform rows are everybody's, office rows this office's. */
  async knownLines(ids: readonly string[]): Promise<Map<string, LineRef>> {
    const [platform, office] = await Promise.all([
      this.prisma.client.insuranceLine.findMany({
        where: { id: { in: [...ids] } },
        select: { id: true },
      }),
      this.prisma.client.officeInsuranceLine.findMany({
        where: { id: { in: [...ids] } },
        select: { id: true },
      }),
    ]);
    const known = new Map<string, LineRef>();
    for (const row of platform)
      known.set(row.id, {
        insuranceLineId: row.id,
        officeInsuranceLineId: null,
      });
    for (const row of office)
      known.set(row.id, {
        insuranceLineId: null,
        officeInsuranceLineId: row.id,
      });
    return known;
  }

  // ─── Item 1 — arrival ────────────────────────────────────────────────────────────────────

  createArrival(input: {
    customerId: string;
    insurerId: string;
    authorizationSignedOn: Date;
    customerToldCompanyOn: Date | null;
    lines: LineRef[];
    file: StoredFileInput;
    recordedByUserId: string;
  }): Promise<ArrivalRow> {
    return this.prisma.client.$transaction(async (tx) => {
      const stored = await storeUploadedFile(tx, {
        category: 'BROKER_RELATIONSHIP_PAPER',
        ...input.file,
        uploadedByUserId: input.recordedByUserId,
      });
      return tx.brokerArrival.create({
        data: {
          customerId: input.customerId,
          insurerId: input.insurerId,
          authorizationSignedOn: input.authorizationSignedOn,
          authorizationDocumentId: stored.id,
          customerToldCompanyOn: input.customerToldCompanyOn,
          recordedByUserId: input.recordedByUserId,
          lines: { create: input.lines },
        },
        include: ARRIVAL_INCLUDE,
      });
    });
  }

  findArrival(id: string): Promise<ArrivalRow | null> {
    return this.prisma.client.brokerArrival.findUnique({
      where: { id },
      include: ARRIVAL_INCLUDE,
    });
  }

  updateArrivalCompany(
    id: string,
    data: {
      customerToldCompanyOn?: Date | null;
      companyAnswer?: BrokerArrivalCompanyAnswer;
      companyAnsweredOn?: Date | null;
      companyAnswerNote?: string | null;
    },
  ): Promise<ArrivalRow> {
    return this.prisma.client.brokerArrival.update({
      where: { id },
      data,
      include: ARRIVAL_INCLUDE,
    });
  }

  /** One page of arrivals. The id breaks a tie, so two pages never share or skip a row. */
  pageArrivals(
    filter: BrokerListFilter,
    window: PageWindow,
  ): Promise<ArrivalRow[]> {
    return this.prisma.client.brokerArrival.findMany({
      where: buildBrokerListWhere(filter),
      include: ARRIVAL_INCLUDE,
      orderBy: [{ recordedAt: 'desc' }, { id: 'asc' }],
      take: window.take,
      skip: window.skip,
    });
  }

  /**
   * How many rows each of the four lists holds for this reader — counted on the SAME `where`
   * each page query runs, so a tab's count and its pages can never disagree.
   */
  async moveCounts(filter: BrokerListFilter): Promise<{
    arrivals: number;
    held: number;
    departures: number;
    appointments: number;
  }> {
    const where = buildBrokerListWhere(filter);
    const [arrivals, held, departures, appointments] = await Promise.all([
      this.prisma.client.brokerArrival.count({ where }),
      this.prisma.client.policyHeldThroughAnotherBroker.count({ where }),
      this.prisma.client.customerDeparture.count({ where }),
      this.prisma.client.soleBrokerAppointment.count({ where }),
    ]);
    return { arrivals, held, departures, appointments };
  }

  // ─── Item 2 — a policy held through another broker ───────────────────────────────────────

  createHeldPolicy(input: {
    customerId: string;
    arrivalId: string | null;
    insurerId: string;
    line: LineRef;
    policyNumber: string | null;
    endsOn: Date;
    recordedByUserId: string;
  }): Promise<HeldPolicyRow> {
    return this.prisma.client.policyHeldThroughAnotherBroker.create({
      data: {
        customerId: input.customerId,
        arrivalId: input.arrivalId,
        insurerId: input.insurerId,
        ...input.line,
        policyNumber: input.policyNumber,
        endsOn: input.endsOn,
        recordedByUserId: input.recordedByUserId,
      },
      include: HELD_INCLUDE,
    });
  }

  /** ONE customer's policies with other brokers — the card that shows both sides at once. */
  heldPoliciesOfCustomer(customerId: string): Promise<HeldPolicyRow[]> {
    return this.prisma.client.policyHeldThroughAnotherBroker.findMany({
      where: { customerId },
      include: HELD_INCLUDE,
      orderBy: [{ endsOn: 'asc' }, { id: 'asc' }],
      take: 500,
    });
  }

  findHeldPolicy(id: string): Promise<HeldPolicyRow | null> {
    return this.prisma.client.policyHeldThroughAnotherBroker.findUnique({
      where: { id },
      include: HELD_INCLUDE,
    });
  }

  pageHeldPolicies(
    filter: BrokerListFilter,
    window: PageWindow,
  ): Promise<HeldPolicyRow[]> {
    return this.prisma.client.policyHeldThroughAnotherBroker.findMany({
      where: buildBrokerListWhere(filter),
      include: HELD_INCLUDE,
      orderBy: [{ endsOn: 'asc' }, { id: 'asc' }],
      take: window.take,
      skip: window.skip,
    });
  }

  /** Held policies ending on or before `windowEnd` that have no renewal opportunity yet. */
  heldPoliciesDueForRenewal(windowEnd: Date, today: Date) {
    return this.prisma.client.policyHeldThroughAnotherBroker.findMany({
      where: {
        renewalOpportunityId: null,
        endsOn: { lte: windowEnd, gte: today },
      },
      select: {
        id: true,
        customerId: true,
        insuranceLineId: true,
        endsOn: true,
      },
      orderBy: { endsOn: 'asc' },
      take: 500,
    });
  }

  /**
   * Raise the renewal opportunity for one held policy — once. The opportunity is created and
   * linked in ONE transaction, and the link is written only while the row still has none, so two
   * sweeps cannot raise two.
   */
  raiseRenewalOpportunity(input: {
    heldPolicyId: string;
    customerId: string;
    createdByUserId: string;
    now: Date;
  }): Promise<string | null> {
    return this.prisma.client.$transaction(async (tx) => {
      const opportunity = await tx.opportunity.create({
        data: {
          customerId: input.customerId,
          isRenewal: true,
          createdByUserId: input.createdByUserId,
        },
        select: { id: true },
      });
      const linked = await tx.policyHeldThroughAnotherBroker.updateMany({
        where: { id: input.heldPolicyId, renewalOpportunityId: null },
        data: {
          renewalOpportunityId: opportunity.id,
          renewalRaisedAt: input.now,
        },
      });
      if (linked.count === 1) return opportunity.id;
      // Somebody else raised it between the read and this write: undo ours.
      await tx.opportunity.delete({ where: { id: opportunity.id } });
      return null;
    });
  }

  // ─── Item 5 — departure ──────────────────────────────────────────────────────────────────

  createDeparture(input: {
    customerId: string;
    leftOn: Date;
    note: string | null;
    lines: LineRef[];
    file: StoredFileInput | null;
    recordedByUserId: string;
  }): Promise<DepartureRow> {
    return this.prisma.client.$transaction(async (tx) => {
      const stored = input.file
        ? await storeUploadedFile(tx, {
            category: 'BROKER_RELATIONSHIP_PAPER',
            ...input.file,
            uploadedByUserId: input.recordedByUserId,
          })
        : null;
      return tx.customerDeparture.create({
        data: {
          customerId: input.customerId,
          leftOn: input.leftOn,
          note: input.note,
          documentId: stored?.id ?? null,
          recordedByUserId: input.recordedByUserId,
          lines: { create: input.lines },
        },
        include: DEPARTURE_INCLUDE,
      });
    });
  }

  pageDepartures(
    filter: BrokerListFilter,
    window: PageWindow,
  ): Promise<DepartureRow[]> {
    return this.prisma.client.customerDeparture.findMany({
      where: buildBrokerListWhere(filter),
      include: DEPARTURE_INCLUDE,
      orderBy: [{ recordedAt: 'desc' }, { id: 'asc' }],
      take: window.take,
      skip: window.skip,
    });
  }

  /**
   * The policies of these customers that are still in force, with the line each is on — what a
   * departure goes on serving, and what «the end of the relationship» is measured from.
   */
  policiesInForce(customerIds: readonly string[]) {
    return this.prisma.client.policy.findMany({
      where: {
        // An empty list matches nothing, which is the right answer for no customers.
        customerId: { in: [...customerIds] },
        status: { notIn: ['CANCELLED', 'EXPIRED'] },
        discardedAt: null,
      },
      select: {
        id: true,
        customerId: true,
        policyNumber: true,
        insuranceLine: true,
        ...INSURANCE_LINE_NAME_INCLUDE,
        insuranceLineId: true,
        officeInsuranceLineId: true,
        expiryDate: true,
      },
      take: 2000,
    });
  }

  /** Every (customer, line) a departure has named — what the renewal sweep leaves alone. */
  async departedLines(customerIds: readonly string[]) {
    if (customerIds.length === 0) return [];
    const rows = await this.prisma.client.brokerRelationLine.findMany({
      where: { departure: { customerId: { in: [...customerIds] } } },
      select: {
        insuranceLineId: true,
        officeInsuranceLineId: true,
        departure: { select: { customerId: true } },
      },
    });
    return rows.map((row) => ({
      customerId: row.departure!.customerId,
      insuranceLineId: row.insuranceLineId,
      officeInsuranceLineId: row.officeInsuranceLineId,
    }));
  }

  // ─── Item 7 — the sole-broker appointment letter ─────────────────────────────────────────

  createAppointment(input: {
    customerId: string;
    signedOn: Date;
    validFrom: Date;
    validTo: Date | null;
    lines: LineRef[];
    file: StoredFileInput;
    recordedByUserId: string;
  }): Promise<AppointmentRow> {
    return this.prisma.client.$transaction(async (tx) => {
      const stored = await storeUploadedFile(tx, {
        category: 'BROKER_RELATIONSHIP_PAPER',
        ...input.file,
        uploadedByUserId: input.recordedByUserId,
      });
      return tx.soleBrokerAppointment.create({
        data: {
          customerId: input.customerId,
          signedOn: input.signedOn,
          validFrom: input.validFrom,
          validTo: input.validTo,
          documentId: stored.id,
          recordedByUserId: input.recordedByUserId,
          lines: { create: input.lines },
        },
        include: APPOINTMENT_INCLUDE,
      });
    });
  }

  pageAppointments(
    filter: BrokerListFilter,
    window: PageWindow,
  ): Promise<AppointmentRow[]> {
    return this.prisma.client.soleBrokerAppointment.findMany({
      where: buildBrokerListWhere(filter),
      include: APPOINTMENT_INCLUDE,
      orderBy: [{ recordedAt: 'desc' }, { id: 'asc' }],
      take: window.take,
      skip: window.skip,
    });
  }

  /** The customer a paper of this module belongs to, or null when it is no such paper. */
  async customerOfMovePaper(
    documentId: string,
  ): Promise<{ customerId: string; ownerUserId: string; kind: string } | null> {
    const [arrival, departure, appointment] = await Promise.all([
      this.prisma.client.brokerArrival.findFirst({
        where: { authorizationDocumentId: documentId },
        select: { customer: CUSTOMER_NAME },
      }),
      this.prisma.client.customerDeparture.findFirst({
        where: { documentId },
        select: { customer: CUSTOMER_NAME },
      }),
      this.prisma.client.soleBrokerAppointment.findFirst({
        where: { documentId },
        select: { customer: CUSTOMER_NAME },
      }),
    ]);
    const hit = arrival
      ? { row: arrival, kind: 'BrokerArrival' }
      : departure
        ? { row: departure, kind: 'CustomerDeparture' }
        : appointment
          ? { row: appointment, kind: 'SoleBrokerAppointment' }
          : null;
    if (hit === null) return null;
    return {
      customerId: hit.row.customer.id,
      ownerUserId: hit.row.customer.ownerUserId,
      kind: hit.kind,
    };
  }

  // ─── Item 8 — co-brokerage ───────────────────────────────────────────────────────────────

  /**
   * One paper of a co-brokerage case, stored BEFORE the agreement that will name it.
   *
   * ⚠️ One file per request is a premise of the upload exposure record
   * (`multipart-upload-exposure.inventory.spec.ts`), and an agreement may arrive with three
   * papers. So each paper is uploaded on its own and the agreement is then recorded naming them.
   * It carries its customer, and a paper no agreement named within the office's days is told about and
   * then deleted (owner decision 233/2).
   */
  storeCoBrokeragePaper(
    file: StoredFileInput,
    customerId: string,
    uploadedByUserId: string,
  ): Promise<{ id: string; fileName: string }> {
    return this.prisma.client.$transaction(async (tx) => {
      const stored = await storeUploadedFile(tx, {
        category: 'CO_BROKERAGE_PAPER',
        ...file,
        uploadedByUserId,
      });
      await tx.coBrokeragePaper.create({
        data: { documentId: stored.id, customerId, uploadedByUserId },
      });
      return { id: stored.id, fileName: file.fileName };
    });
  }

  /**
   * Which of these ids are papers of THIS customer that no agreement names and that still stand.
   * Anything else — another customer's, one already on an agreement, one deleted — is not in the
   * answer. Any holder of `co-brokerage.manage` may attach a colleague's paper (decision 233/2).
   */
  async unclaimedCoBrokeragePapers(
    ids: string[],
    customerId: string,
  ): Promise<Set<string>> {
    if (ids.length === 0) return new Set();
    const rows = await this.prisma.client.$queryRaw<{ id: string }[]>`
      SELECT "documentId" AS id FROM "CoBrokeragePaper"
       WHERE "documentId" = ANY (${ids}::text[]) AND "customerId" = ${customerId}
         AND "deletedAt" IS NULL AND NOT "co_brokerage_paper_is_attached"("documentId")`;
    return new Set(rows.map((r) => r.id));
  }

  /** A paper no agreement names yet, with the customer it was uploaded for. */
  findLoosePaper(documentId: string) {
    return this.prisma.client.coBrokeragePaper.findFirst({
      where: { documentId, deletedAt: null },
      select: {
        uploadedByUserId: true,
        customer: { select: { id: true, ownerUserId: true } },
      },
    });
  }

  /**
   * Holds the papers while an agreement takes them. The nightly deletion locks the same rows, so of the
   * two one waits, and a paper is never deleted from under the agreement that has just named it.
   */
  private async holdPapers(
    tx: Pick<Prisma.TransactionClient, '$queryRaw'>,
    ids: (string | null | undefined)[],
  ): Promise<void> {
    const named = ids.filter((id): id is string => typeof id === 'string');
    if (named.length === 0) return;
    const held = await tx.$queryRaw<{ id: string }[]>`
      SELECT "id" FROM "CoBrokeragePaper"
       WHERE "documentId" = ANY (${named}::text[]) AND "deletedAt" IS NULL FOR UPDATE`;
    if (held.length !== named.length) throw new PaperGoneError();
  }

  /**
   * The other broker as one record of THIS office: the one chosen, or the one whose licence number this is, or
   * the one of this name with no number recorded, or a new one. ⛔ No other office is asked about him, even
   * where he is one of this platform (owner decision 224/1). `null`: the one chosen is not there.
   */
  private async partnerOf(
    tx: Pick<MoneyTx, 'partnerBroker' | '$queryRaw'>,
    of: PartnerNamed,
  ): Promise<string | null> {
    const { name, licenseNumber, byUserId } = of;
    // Two people naming one new broker at once make one record of him.
    await tx.$queryRaw`SELECT 1 AS ok FROM pg_advisory_xact_lock(hashtext(current_setting('app.current_org_id', true)), hashtext('partner broker'))`;
    const byLicence = licenseNumber
      ? await tx.partnerBroker.findFirst({ where: { licenseNumber } })
      : null;
    const chosen = of.partnerId
      ? await tx.partnerBroker.findUnique({ where: { id: of.partnerId } })
      : null;
    if (of.partnerId && !chosen) return null;
    const known =
      byLicence ??
      chosen ??
      (await tx.partnerBroker.findFirst({
        where: {
          name: { equals: name, mode: 'insensitive' },
          ...(licenseNumber ? { licenseNumber: null } : {}),
        },
        orderBy: { recordedAt: 'asc' },
      }));
    if (known && (!licenseNumber || known.licenseNumber === licenseNumber)) {
      return known.id;
    }
    if (known && known.licenseNumber === null) {
      await tx.partnerBroker.update({
        where: { id: known.id },
        data: { licenseNumber },
      });
      return known.id;
    }
    // Another licence number is another broker.
    const added = await tx.partnerBroker.create({
      data: { name, licenseNumber, recordedByUserId: byUserId },
    });
    return added.id;
  }

  partners() {
    return this.prisma.client.partnerBroker.findMany({
      select: { id: true, name: true, licenseNumber: true },
      orderBy: [{ name: 'asc' }, { id: 'asc' }],
    });
  }

  createCoBrokerage(
    input: Omit<
      Prisma.CoBrokerageAgreementUncheckedCreateInput,
      'partnerId'
    > & { partnerId?: string },
  ): Promise<CoBrokerageRow | null> {
    const { partnerId: chosen, ...data } = input;
    return this.prisma.client.$transaction(async (tx) => {
      await this.holdPapers(tx, [
        data.customerConsentDocumentId,
        data.insurerConsentDocumentId,
        data.agreementDocumentId,
      ]);
      const partnerId = await this.partnerOf(tx, {
        partnerId: chosen,
        name: data.otherBrokerName,
        licenseNumber: data.otherBrokerLicenseNumber ?? null,
        byUserId: data.recordedByUserId,
      });
      if (partnerId === null) return null;
      return tx.coBrokerageAgreement.create({
        data: { ...data, partnerId },
        include: CO_BROKERAGE_INCLUDE,
      });
    });
  }

  /**
   * Write the agreement ONLY while it is still the record the editor opened.
   *
   * 🔴 It was a plain update of a row read a moment earlier: two people who opened the same
   * agreement each saved over the other and the second save won in silence. The write is
   * conditional on the `updatedAt` the editor was shown, in the write itself — never a read and
   * then a write — so of two saves from the same opened state exactly one lands. `null` means
   * the record changed in between, and nothing was written.
   */
  async updateCoBrokerageIfUnchanged(
    id: string,
    openedAt: Date,
    data: Prisma.CoBrokerageAgreementUncheckedUpdateManyInput,
    /** Who he is now, where his licence number is another one than it was. */
    partner: PartnerNamed | null,
  ): Promise<CoBrokerageRow | null> {
    const written = await this.prisma.client.$transaction(async (tx) => {
      await this.holdPapers(tx, [
        data.customerConsentDocumentId as string | undefined,
        data.insurerConsentDocumentId as string | undefined,
        data.agreementDocumentId as string | undefined,
      ]);
      const partnerId = partner && (await this.partnerOf(tx, partner));
      if (partnerId && partnerId !== partner.partnerId) {
        const [{ issued }] = await tx.$queryRaw<{ issued: boolean }[]>`
          SELECT EXISTS (SELECT 1 FROM "CommissionSplit"
                          WHERE "agreementId" = ${id} AND "replacedAt" IS NULL
                            AND policy_is_issued("policyId")) AS issued`;
        if (issued) throw new AnotherPartnerError();
      }
      return tx.coBrokerageAgreement.updateMany({
        where: { id, updatedAt: openedAt },
        data: { ...data, ...(partnerId ? { partnerId } : {}) },
      });
    });
    if (written.count !== 1) return null;
    return this.findCoBrokerage(id);
  }

  findCoBrokerage(id: string): Promise<CoBrokerageRow | null> {
    return this.prisma.client.coBrokerageAgreement.findUnique({
      where: { id },
      include: CO_BROKERAGE_INCLUDE,
    });
  }

  pageCoBrokerage(
    filter: BrokerListFilter,
    state: 'incomplete' | 'complete' | undefined,
    window: PageWindow,
  ): Promise<CoBrokerageRow[]> {
    return this.prisma.client.coBrokerageAgreement.findMany({
      where: buildCoBrokerageWhere(filter, state),
      include: CO_BROKERAGE_INCLUDE,
      orderBy: [{ recordedAt: 'desc' }, { id: 'asc' }],
      take: window.take,
      skip: window.skip,
    });
  }

  /** Counted on the same `where` as the page of that state. */
  countCoBrokerage(
    filter: BrokerListFilter,
    state: 'incomplete' | 'complete',
  ): Promise<number> {
    return this.prisma.client.coBrokerageAgreement.count({
      where: buildCoBrokerageWhere(filter, state),
    });
  }

  findCoBrokerageByPaper(documentId: string): Promise<CoBrokerageRow | null> {
    return this.prisma.client.coBrokerageAgreement.findFirst({
      where: {
        OR: [
          { customerConsentDocumentId: documentId },
          { insurerConsentDocumentId: documentId },
          { agreementDocumentId: documentId },
        ],
      },
      include: CO_BROKERAGE_INCLUDE,
    });
  }

  // ─── Item 6 — the licence wind-down list ─────────────────────────────────────────────────

  /**
   * Contracts made BEFORE the act took effect and not yet ended on that day. Read from the
   * policy's own dates; nothing is stamped on a policy.
   */
  /**
   * EVERY such contract, as an id and the three columns of its latest arrangement — and nothing
   * else. «Something is still owed» is a fact about the LATEST arrangement of a policy, which a
   * relation filter cannot say (it answers «some» or «none» of them), so the list is sorted into
   * its two states from this narrow read and only the page asked for is then read in full.
   * ⛔ No cap: a cap here would decide which contracts the office is never shown.
   */
  windDownScan(since: Date, search?: string): Promise<WindDownScanRow[]> {
    return this.prisma.client.policy.findMany({
      where: windDownWhere(since, search),
      select: WIND_DOWN_SCAN_SELECT,
      orderBy: [{ expiryDate: 'asc' }, { id: 'asc' }],
    });
  }

  /** The contracts of one page, in full, in the order the ids were given. */
  async windDownPolicies(ids: readonly string[]): Promise<WindDownPolicyRow[]> {
    if (ids.length === 0) return [];
    const rows = await this.prisma.client.policy.findMany({
      where: { id: { in: [...ids] } },
      select: WIND_DOWN_POLICY_SELECT,
    });
    const byId = new Map(rows.map((row) => [row.id, row]));
    return ids.flatMap((id) => {
      const row = byId.get(id);
      return row === undefined ? [] : [row];
    });
  }

  /** Whether this policy is one of the contracts made before the act and not ended by it. */
  async isServedAfter(since: Date, policyId: string): Promise<boolean> {
    return (
      (await this.prisma.client.policy.count({
        where: { ...windDownWhere(since), id: policyId },
      })) === 1
    );
  }

  findPolicyForWindDown(id: string): Promise<WindDownPolicyRow | null> {
    return this.prisma.client.policy.findUnique({
      where: { id },
      select: WIND_DOWN_POLICY_SELECT,
    });
  }

  createWindDownArrangement(input: {
    policyId: string;
    kind: LicenseWindDownArrangementKind;
    otherBrokerName: string | null;
    otherBrokerLicenseNumber: string | null;
    insurerToldOn: Date | null;
    note: string | null;
    file: StoredFileInput | null;
    recordedByUserId: string;
  }) {
    return this.prisma.client.$transaction(async (tx) => {
      const stored = input.file
        ? await storeUploadedFile(tx, {
            category: 'LICENSE_WIND_DOWN_CONSENT',
            ...input.file,
            uploadedByUserId: input.recordedByUserId,
          })
        : null;
      return tx.licenseWindDownArrangement.create({
        data: {
          policyId: input.policyId,
          kind: input.kind,
          otherBrokerName: input.otherBrokerName,
          otherBrokerLicenseNumber: input.otherBrokerLicenseNumber,
          insurerToldOn: input.insurerToldOn,
          note: input.note,
          customerConsentDocumentId: stored?.id ?? null,
          recordedByUserId: input.recordedByUserId,
        },
      });
    });
  }

  async windDownConsentExists(documentId: string): Promise<boolean> {
    return (
      (await this.prisma.client.licenseWindDownArrangement.count({
        where: { customerConsentDocumentId: documentId },
      })) > 0
    );
  }

  // ─── People's names, for the views ───────────────────────────────────────────────────────

  async userNames(ids: readonly string[]): Promise<Map<string, string>> {
    const unique = [...new Set(ids)];
    if (unique.length === 0) return new Map();
    const rows = await this.prisma.client.user.findMany({
      where: { id: { in: unique } },
      select: { id: true, fullName: true },
    });
    return new Map(rows.map((row) => [row.id, row.fullName]));
  }
}
