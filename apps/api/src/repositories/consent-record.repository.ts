import { INSURER_IDENTITY_SELECT } from './insurer-identity';
import { Injectable } from '@nestjs/common';
import type { ConsentRecord, Prisma } from '@ibms/db';
import { PrismaService } from '../prisma/prisma.service';
import type { ConsentChannel } from '@prisma/client';
import { filePaper } from '../modules/paper/file-paper';

/**
 * OWNER DECISION 242/4 — where a signed consent paper is kept in the papers store. A category the
 * general document register neither lists nor serves (`SERVED_BY_THEIR_OWN_ROUTES`); the document
 * names no customer, so the one route that opens it is the consent's own.
 */
export const SIGNED_CONSENT_PAPER_CATEGORY = 'CUSTOMER_PAPER' as const;

/*
 * RULE 2 — WHOSE CONSENT, BY NAME. The register's Subject column rendered `Lead <8 chars>` or a
 * bare sliced uuid, which identifies nobody — and that column is the whole point of a consent
 * register.
 *
 * All three subject relations, because a record names one of the three and the service allows at
 * most one. Each name column is NOT NULL on its own model, so a named subject always has a name.
 *
 * `ConsentRecordWithSubject` derives from this object, so the type widens with it and names every
 * site.
 */
export const WITH_SUBJECT = {
  include: {
    customer: { select: { legalName: true } },
    // The whole identity, not the two office-local columns: those are NULL for a company that
    // comes from the registry, and a consent that NAMES a company has to be able to say which.
    insurer: { select: INSURER_IDENTITY_SELECT },
    lead: { select: { fullName: true } },
    insuredPerson: { select: { fullName: true } },
  },
} as const;

/** The day and the way he was told that it was carried out (PRIV-SOP-04 step 10). */
export interface ToldOfIt {
  withdrawalToldOn: Date;
  withdrawalToldChannel: ConsentChannel;
  withdrawalToldByUserId: string;
}
export interface WithdrawalFacts extends Partial<ToldOfIt> {
  withdrawnAt: Date;
  withdrawnByUserId: string;
  withdrawalReason: string | null;
}
class NotAllOfThemError extends Error {}

type ConsentRecordRead = Prisma.ConsentRecordGetPayload<typeof WITH_SUBJECT>;
export type ConsentRecordWithSubject = ConsentRecordRead & {
  /** The paper he signed was erased with his identity: the consent stays, its file is gone. */
  signedPaperErased: boolean;
  /** CLOSING STAGE 1 (PRIV-FRM-05): when his request came, and who carried it out and told him. */
  withdrawalRequestedAt: Date | null;
  withdrawnByName: string | null;
  withdrawalToldByName: string | null;
};
const NOT_WITHDRAWN = {
  signedPaperErased: false,
  withdrawalRequestedAt: null,
  withdrawnByName: null,
  withdrawalToldByName: null,
};

/**
 * M03 — Consent Management (backlog Part D §5.1). Owns the `ConsentRecord`
 * rows, wrapping `PrismaService` (services depend on repositories in this
 * codebase, never on Prisma directly). Reads used by `#44`'s marketing gate
 * live in `communication.repository.ts` (that module only *reads* consent;
 * this one owns the capture / withdrawal writes).
 *
 * `withdrawnAt` moves are status-conditional `updateMany`s (never a bare
 * `.withdrawnAt =` — `ibms-brain/meta/lex/race-safe-invariants.md`); a
 * 0-row result means the record was already withdrawn, or was never
 * granted.
 */
@Injectable()
export class ConsentRecordRepository {
  constructor(private readonly prisma: PrismaService) {}

  customerExists(customerId: string): Promise<boolean> {
    return this.prisma.client.customer
      .count({ where: { id: customerId } })
      .then((n) => n > 0);
  }

  insurerExists(insurerId: string): Promise<boolean> {
    return this.prisma.client.insurer
      .count({ where: { id: insurerId } })
      .then((n) => n > 0);
  }

  /**
   * 🔴 OWNER DECISION 218 RULING 3 — the consent a send relies on: THIS customer, THIS insurer,
   * granted and not withdrawn. ⛔ Never «any sharing consent of the customer»: agreement for one
   * company never covers another, and a consent that names no company covers none.
   */
  findActiveSharingConsents(
    customerId: string,
    insurerIds: readonly string[],
  ): Promise<{ id: string; insurerId: string | null }[]> {
    return this.prisma.client.consentRecord.findMany({
      where: {
        customerId,
        purpose: 'SHARING_WITH_INSURER',
        insurerId: { in: [...insurerIds] },
        granted: true,
        withdrawnAt: null,
      },
      orderBy: { createdAt: 'desc' },
      select: { id: true, insurerId: true },
    });
  }

  insuredPersonExists(insuredPersonId: string): Promise<boolean> {
    return this.prisma.client.insuredPerson
      .count({ where: { id: insuredPersonId } })
      .then((n) => n > 0);
  }

  leadExists(leadId: string): Promise<boolean> {
    // OWNER DECISION 242/1 — no consent is taken from a lead who was erased.
    return this.prisma.client.lead
      .count({ where: { id: leadId, identityErasedAt: null } })
      .then((n) => n > 0);
  }

  create(input: {
    customerId: string | null;
    insuredPersonId: string | null;
    leadId: string | null;
    /** Owner decision 218 ruling 2 — the one insurer a disclosure consent names, or none. */
    insurerId?: string | null;
    purpose: string;
    isMarketing: boolean;
    granted: boolean;
    consentTextVersion: string;
    /*
     * 🔴 OWNER DECISION 189's three new facts, and all three are REQUIRED here while NULLABLE on
     * the column.
     *
     * The column is nullable because 82 rows predate the build and ⛔ nothing is back-filled
     * (ruling 5). The INPUT is required because every NEW consent must carry all three — her
     * ruling 1 lists them among the five facts a consent records — and an optional field here is
     * how a create path forgets one and produces a row indistinguishable from a pre-build one.
     */
    consentTextVersionId: string;
    channel: ConsentChannel;
    capturedByUserId: string;
    grantedAt: Date | null;
    /** Module 11 — an agreement to longer keeping: what for, and its last day. */
    statedPurpose: string | null;
    validUntil: Date | null;
  }): Promise<ConsentRecordWithSubject> {
    return this.prisma.client.consentRecord
      .create({ ...WITH_SUBJECT, data: this.columns(input) })
      .then((row) => ({ ...row, ...NOT_WITHDRAWN }));
  }

  /**
   * What a consent names by a bare id, in one read for the page: whether its paper was erased, when its
   * withdrawal was asked for, and the two people who carried it out.
   */
  private async withWhatItNames(
    rows: ConsentRecordRead[],
  ): Promise<ConsentRecordWithSubject[]> {
    const papers = rows.flatMap((r) => r.signedPaperDocumentId ?? []);
    const erased = new Set(
      papers.length === 0
        ? []
        : (
            await this.prisma.client.documentContent.findMany({
              where: { documentId: { in: papers }, erasedAt: { not: null } },
              select: { documentId: true },
            })
          ).map((c) => c.documentId),
    );
    const withdrawn = rows.filter((r) => r.withdrawnAt !== null);
    const people = withdrawn.flatMap((r) =>
      [r.withdrawnByUserId, r.withdrawalToldByUserId].filter(
        (id) => id !== null,
      ),
    );
    const names = new Map(
      people.length === 0
        ? []
        : (
            await this.prisma.client.user.findMany({
              where: { id: { in: people } },
              select: { id: true, fullName: true },
            })
          ).map((u) => [u.id, u.fullName]),
    );
    const asked = new Map(
      withdrawn.length === 0
        ? []
        : (
            await this.prisma.client.slaTimer.groupBy({
              by: ['entityId'],
              where: {
                entityType: 'ConsentRecord',
                workflowName: 'consent_withdrawal',
                entityId: { in: withdrawn.map((r) => r.id) },
              },
              _min: { createdAt: true },
            })
          ).map((timer) => [timer.entityId, timer._min.createdAt]),
    );
    return rows.map((r) => ({
      ...r,
      signedPaperErased:
        r.signedPaperDocumentId !== null && erased.has(r.signedPaperDocumentId),
      withdrawalRequestedAt: asked.get(r.id) ?? null,
      withdrawnByName: names.get(r.withdrawnByUserId ?? '') ?? null,
      withdrawalToldByName: names.get(r.withdrawalToldByUserId ?? '') ?? null,
    }));
  }

  /**
   * OWNER DECISION 242/4 — the same consent, with the paper he signed. The paper was uploaded
   * first by this same person; it is filed and named by the consent in ONE transaction, so a
   * paper that is not his, or is already filed, is refused and no consent is written.
   */
  createWithSignedPaper(
    input: Parameters<ConsentRecordRepository['create']>[0],
    signedPaper: { paperId: string; uploadedByUserId: string },
  ): Promise<ConsentRecordWithSubject> {
    return this.prisma.client.$transaction(async (tx) => {
      const paper = await filePaper(tx, {
        ...signedPaper,
        category: SIGNED_CONSENT_PAPER_CATEGORY,
        classification: 'CONFIDENTIAL',
      });
      const row = await tx.consentRecord.create({
        ...WITH_SUBJECT,
        data: { ...this.columns(input), signedPaperDocumentId: paper.id },
      });
      return { ...row, ...NOT_WITHDRAWN };
    });
  }

  /** The signed paper this consent holds, by its name in the store. Null: none, or erased. */
  async signedPaperOf(id: string): Promise<{
    documentId: string;
    fileName: string;
    customerId: string | null;
  } | null> {
    const consent = await this.prisma.client.consentRecord.findUnique({
      where: { id },
      select: { signedPaperDocumentId: true, customerId: true },
    });
    if (!consent?.signedPaperDocumentId) return null;
    const document = await this.prisma.client.document.findFirst({
      where: {
        id: consent.signedPaperDocumentId,
        category: SIGNED_CONSENT_PAPER_CATEGORY,
        content: { is: { erasedAt: null } },
      },
      select: { id: true, fileName: true },
    });
    return document === null
      ? null
      : {
          documentId: document.id,
          fileName: document.fileName,
          customerId: consent.customerId,
        };
  }

  private columns(
    input: Parameters<ConsentRecordRepository['create']>[0],
  ): Prisma.ConsentRecordUncheckedCreateInput {
    return {
      customerId: input.customerId,
      insuredPersonId: input.insuredPersonId,
      leadId: input.leadId,
      insurerId: input.insurerId ?? null,
      purpose: input.purpose as ConsentRecord['purpose'],
      isMarketing: input.isMarketing,
      granted: input.granted,
      consentTextVersion: input.consentTextVersion,
      /*
       * 🔴 THESE THREE WERE DECLARED ABOVE AND NOT WRITTEN HERE, AND CI STEP 29 IS THE ONLY
       * THING THAT COULD HAVE SAID SO.
       *
       * The input type required all three and the paragraph above argues for why — and this
       * `data` block named NONE of them, so every new consent stored `consentTextVersionId`,
       * `channel` and `capturedByUserId` as NULL: the three facts owner decision 189 ruling 1
       * exists to record, absent, on a row indistinguishable from the 82 that predate the build.
       *
       * ⚠️ NOTHING LOCAL COULD SEE IT. `tsc` ignores an input property no one reads, the
       * service's unit tests mock this repository and therefore assert only what the SERVICE
       * passed, and Prisma silently accepts a `data` object missing optional columns. ⛔ The
       * same defect class as `endorsement.repository.ts`'s `toColumns`, which dropped
       * `issuedUnderStudyLicenseId` for as long as that column existed — TWICE in one batch,
       * which is why `consent-record.repository.spec.ts` now asserts the `data` object itself.
       */
      consentTextVersionId: input.consentTextVersionId,
      channel: input.channel,
      capturedByUserId: input.capturedByUserId,
      grantedAt: input.grantedAt,
      statedPurpose: input.statedPurpose,
      validUntil: input.validUntil,
    };
  }

  /** The customer's number when his file is blocked, null when it is open. */
  blockedCustomerNumber(customerId: string): Promise<number | null> {
    return this.prisma.client.customer
      .findFirst({
        where: { id: customerId, blockedOn: { not: null } },
        select: { customerNumber: true },
      })
      .then((row) => row?.customerNumber ?? null);
  }

  /** Module 11 — agreements to longer keeping a retention extension may rest on today. */
  findLongerKeeping(today: Date): Promise<ConsentRecordRead[]> {
    return this.prisma.client.consentRecord.findMany({
      ...WITH_SUBJECT,
      where: {
        purpose: 'KEEPING_RECORDS_LONGER',
        granted: true,
        withdrawnAt: null,
        customerId: { not: null },
        validUntil: { gte: today },
      },
      orderBy: { createdAt: 'desc' },
      take: 500,
    });
  }

  async findById(id: string): Promise<ConsentRecordWithSubject | null> {
    const row = await this.prisma.client.consentRecord.findUnique({
      where: { id },
      ...WITH_SUBJECT,
    });
    return row === null ? null : (await this.withWhatItNames([row]))[0];
  }

  /**
   * The three consent counts the DPO workspace reports, computed by the
   * database over EVERY row rather than by scanning a capped page and counting
   * in memory.
   *
   * The old shape read the 1,000 most recent records and tallied them, which
   * silently under-reported the moment the table passed that many — it already
   * had. A compliance figure that quietly describes a subset of the records is
   * worse than one that is expensive, and three counts are neither.
   *
   * The three buckets partition the table exactly, mirroring
   * `deriveConsentView`'s `isActive = granted && withdrawnAt === null`:
   * active (granted, not withdrawn), withdrawn (withdrawnAt set, whatever
   * `granted` says), declined (never granted, never withdrawn).
   *
   * One interactive transaction, so the three counts are a single consistent
   * snapshot — the capped scan they replace was at least that, and three
   * independent reads would not be.
   */
  countByConsentState(): Promise<{
    activeCount: number;
    withdrawnCount: number;
    declinedCount: number;
  }> {
    return this.prisma.client.$transaction(async (tx) => {
      const activeCount = await tx.consentRecord.count({
        where: { granted: true, withdrawnAt: null },
      });
      const withdrawnCount = await tx.consentRecord.count({
        where: { withdrawnAt: { not: null } },
      });
      const declinedCount = await tx.consentRecord.count({
        where: { granted: false, withdrawnAt: null },
      });
      return { activeCount, withdrawnCount, declinedCount };
    });
  }

  async findMany(
    scope: {
      customerId?: string;
      insuredPersonId?: string;
      leadId?: string;
      purpose?: string;
      granted?: boolean;
    },
    take: number,
  ): Promise<ConsentRecordWithSubject[]> {
    const rows = await this.prisma.client.consentRecord.findMany({
      ...WITH_SUBJECT,
      where: {
        ...(scope.customerId ? { customerId: scope.customerId } : {}),
        ...(scope.insuredPersonId
          ? { insuredPersonId: scope.insuredPersonId }
          : {}),
        ...(scope.leadId ? { leadId: scope.leadId } : {}),
        ...(scope.purpose
          ? { purpose: scope.purpose as ConsentRecord['purpose'] }
          : {}),
        ...(scope.granted !== undefined ? { granted: scope.granted } : {}),
      },
      orderBy: { createdAt: 'desc' },
      take,
    });
    return this.withWhatItNames(rows);
  }

  /** `granted -> withdrawn`, with the reason he gave and who carried it out. Status-conditional — 0
   * rows means the record was already withdrawn, or `granted` was never
   * true to begin with. */
  recordWithdrawal(
    id: string,
    facts: WithdrawalFacts,
  ): Promise<Prisma.BatchPayload> {
    return this.prisma.client.consentRecord.updateMany({
      where: { id, granted: true, withdrawnAt: null },
      data: facts,
    });
  }

  /** All of them, or none: one that was withdrawn meanwhile leaves the others as they were. */
  withdrawTogether(
    ids: readonly string[],
    facts: WithdrawalFacts,
  ): Promise<boolean> {
    return this.prisma.client
      .$transaction(async (tx) => {
        const { count } = await tx.consentRecord.updateMany({
          where: { id: { in: [...ids] }, granted: true, withdrawnAt: null },
          data: facts,
        });
        if (count !== ids.length) throw new NotAllOfThemError();
        return true;
      })
      .catch((err: unknown) => {
        if (err instanceof NotAllOfThemError) return false;
        throw err;
      });
  }

  /** PRIV-SOP-04 step 10. Written once: 0 means that it stands already, or that nothing was withdrawn. */
  async recordWithdrawalTold(id: string, told: ToldOfIt): Promise<boolean> {
    const { count } = await this.prisma.client.consentRecord.updateMany({
      where: { id, withdrawnAt: { not: null }, withdrawalToldOn: null },
      data: told,
    });
    return count === 1;
  }
}
