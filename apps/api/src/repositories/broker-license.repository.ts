import { Injectable } from '@nestjs/common';
import type { BrokerLicense, Prisma } from '@ibms/db';
import { PrismaService } from '../prisma/prisma.service';
import { filePaper } from '../modules/paper/file-paper';
import type { TenantTransactionClient } from '../prisma/tenant-scope.extension';

/**
 * 🔴 OWNER DECISION 128 — a term AS THE DERIVATION NEEDS IT: the row, plus whether anyone has
 * declared on it.
 *
 * The declaration is a RELATION and the derivation wants a boolean, so the shape is named here
 * rather than inferred at each call site. `null` means nobody has declared, which past the printed
 * expiry means the office may not issue yet — the non-widening direction, and the one decision
 * 136(ب)'s sentence exists for.
 */
export type BrokerLicenseTermRow = BrokerLicense & {
  renewalDeclaration: {
    id: string;
    actorNameShown: string;
    declaredAt: Date;
  } | null;
};

/**
 * OWNER DECISION 242 — the proof that the renewal application was filed: the paper `POST /papers`
 * stored, named by its id, with the Central Bank's number for it.
 */
export interface RenewalProofPaper {
  paperId: string;
  uploadedByUserId: string;
  referenceNumber: string;
}

/** Thrown inside a transaction to abandon it when the conditional write matched no row. */
class NothingClaimed extends Error {}

/**
 * The proof takes its place in the store: a paper of the office's regulatory records, served
 * only from the licence's own route (`SERVED_BY_THEIR_OWN_ROUTES`). INTERNAL, as the licence
 * certificate is: the broker's own regulatory record, not customer data.
 */
function fileRenewalProof(
  tx: TenantTransactionClient,
  proof: RenewalProofPaper,
) {
  return filePaper(tx, {
    paperId: proof.paperId,
    uploadedByUserId: proof.uploadedByUserId,
    category: 'REGULATORY_RECORD_PAPER',
    classification: 'INTERNAL',
  });
}

export interface CreateBrokerLicenseTermInput {
  licenseNumber: string;
  scopeOfAuthorization: string | null;
  issuedAt: Date | null;
  expiresAt: Date;
  /** The certificate, filed in the same transaction as the term it belongs to. */
  certificate: {
    paperId: string;
    uploadedByUserId: string;
  };
}

/**
 * Module 0 item (c) — the office's licence TERMS. One row per term; renewal APPENDS.
 *
 * ## What this replaced, because the shape is worth not reinventing
 *
 * Every method here used to address a row by the constant `BROKER_LICENSE_SINGLETON_ID`, which was
 * the table's PRIMARY KEY. That made the licence one row PLATFORM-WIDE rather than one per office:
 * the second office to call `create` collided on `BrokerLicense_pkey`, and its `findCurrent`
 * returned NULL so the new-business gate passed silently. `renew` was an `updateMany` over that
 * same row, so the term being replaced was erased.
 *
 * Scoping is NOT done by hand here. `tenantScopeExtension` filters every query on this model by the
 * caller's Organization, because `BrokerLicense` carries `organizationId` — so `findTerms()` below
 * returns this office's terms and cannot return another's.
 *
 * Provided by `ComplianceRiskModule` (create/renew/record-a-regulatory-action/read) and by
 * `LicenseGateModule`, which is `@Global()` — the gate reads the terms for every office act that
 * needs a licence, so the six call sites inject the GATE rather than this repository. A stateless
 * wrapper, safe to instantiate twice, the `WatchlistEntryRepository` shape.
 *
 * `PolicyModule` no longer provides it: `PolicyService` used to read the terms itself and derive
 * its own answer, which was the second of three answers this batch collapsed into one.
 */
@Injectable()
export class BrokerLicenseRepository {
  constructor(private readonly prisma: PrismaService) {}

  /**
   * Every term this office holds, newest expiry first.
   *
   * The gate needs the LATEST term, not "the term covering today" — between filing a renewal and
   * the old term expiring an office legitimately holds two. Returning the series rather than one
   * row keeps that decision in `pickCurrentTerm`, where it is tested, instead of in an `orderBy`
   * nobody reads.
   */
  findTerms(): Promise<BrokerLicenseTermRow[]> {
    return this.prisma.client.brokerLicense.findMany({
      orderBy: [{ expiresAt: 'desc' }, { id: 'asc' }],
      /*
       * 🔴 OWNER DECISION 128 — the standing declaration comes back WITH the term, as an id only.
       *
       * One `include` rather than a second query per term: `standing()` is on the hot path (the
       * gate asks it on every placement) and its own comment promises THREE READS, ONE ROUND TRIP.
       * A fourth read here would have broken that quietly.
       *
       * 🔴 OWNER DECISION 159 RULING 3 WIDENED THIS `select` BY EXACTLY TWO COLUMNS, and the
       * sentence below is still the rule for everything it does not name.
       *
       * The screen now prints «أقرّ به {الاسم} في {التاريخ}» under the standing, so the name as
       * it stood and the instant have to travel with the term — and `standing()` is the one read
       * that carries the term to both the gate and the screen.
       *
       * ⛔ `declarationTextShown` and `networkAddress` STAY OUT. Pulling the declaration's text
       * and the actor's address into every licence read would put them on a query that answers
       * «may this office place business», which is more personal data than that question needs;
       * `sensitive-data-handling.md` is the rule and an address is not something a standing
       * needs. The two columns taken are exactly the two the ruling names.
       */
      include: {
        renewalDeclaration: {
          select: { id: true, actorNameShown: true, declaredAt: true },
        },
      },
    });
  }

  findTermById(id: string): Promise<BrokerLicense | null> {
    return this.prisma.client.brokerLicense.findUnique({ where: { id } });
  }

  /**
   * One new term AND its certificate, in ONE transaction.
   *
   * Both or neither, deliberately. `certificateDocumentId` is NOT NULL, so a term cannot be written
   * without a document — but two sequential writes could still leave a `Document` with no term
   * pointing at it if the second failed, which is an orphaned certificate in the office's records.
   * The same reasoning as `POST /admin/users` writing a person and their login together.
   */
  createTerm(input: CreateBrokerLicenseTermInput): Promise<BrokerLicense> {
    return this.prisma.client.$transaction(async (tx) => {
      const certificate = await filePaper(tx, {
        ...input.certificate,
        category: 'BROKER_LICENSE_CERTIFICATE',
        // The licence certificate is the broker's own regulatory record, not customer data.
        classification: 'INTERNAL',
      });

      return tx.brokerLicense.create({
        data: {
          licenseNumber: input.licenseNumber,
          scopeOfAuthorization: input.scopeOfAuthorization,
          issuedAt: input.issuedAt,
          expiresAt: input.expiresAt,
          certificateDocumentId: certificate.id,
        },
      });
    });
  }

  /**
   * Records that the renewal application for the term AFTER this one has been filed.
   *
   * Status-conditional on it not already being set, so a second call is a harmless 0-row match
   * rather than one that moves the recorded filing date — which is the date art. 11's 45-day
   * requirement is measured against, so overwriting it would change whether the office was on time.
   *
   * 🔴 OWNER DECISION 128 — the PROOF is written in the same transaction as the date it belongs
   * to. Optional at this boundary because a filing may be noted before its stamped copy is
   * scanned; the SERVICE is what refuses a proof with no reference.
   *
   * OWNER DECISION 242 — and the proof is an UPLOADED PAPER, filed here. The paper is filed
   * FIRST, so one the store refuses (another person's, or one already filed) is told so by the
   * store's own refusal and writes nothing; and a filing that then matches no row takes the
   * paper's filing back with it, so the paper can be named again.
   */
  recordRenewalRequest(
    id: string,
    requestedAt: Date,
    proof?: RenewalProofPaper,
  ): Promise<Prisma.BatchPayload> {
    return this.claimWithProof(proof, (tx, proofColumns) =>
      tx.brokerLicense.updateMany({
        where: { id, renewalRequestedAt: null },
        data: { renewalRequestedAt: requestedAt, ...proofColumns },
      }),
    );
  }

  /**
   * OWNER DECISION 242 — THE PROOF ATTACHED AFTER THE FILING WAS NOTED, ONCE.
   *
   * One conditional write: a term whose filing is recorded and which holds no proof. A term
   * with no filing, and one that already holds a proof, both match nothing and file nothing —
   * so of two people attaching at once exactly one proof is kept, and a proof is never replaced.
   * ⛔ The filing date is not touched: art. 11's lateness is measured against it.
   */
  attachRenewalProof(
    id: string,
    proof: RenewalProofPaper,
  ): Promise<Prisma.BatchPayload> {
    return this.claimWithProof(proof, (tx, proofColumns) =>
      tx.brokerLicense.updateMany({
        where: {
          id,
          renewalRequestedAt: { not: null },
          renewalProofDocumentId: null,
        },
        data: proofColumns,
      }),
    );
  }

  /**
   * Files the proof and makes the conditional write, both or neither. A write that matched no
   * row answers `count: 0` WITH the paper still unfiled — the transaction is abandoned, which
   * is the only way to un-file it.
   */
  private async claimWithProof(
    proof: RenewalProofPaper | undefined,
    claim: (
      tx: TenantTransactionClient,
      proofColumns: {
        renewalProofDocumentId?: string;
        renewalReferenceNumber?: string;
      },
    ) => Promise<Prisma.BatchPayload>,
  ): Promise<Prisma.BatchPayload> {
    try {
      return await this.prisma.client.$transaction(async (tx) => {
        const document = proof ? await fileRenewalProof(tx, proof) : null;
        const claimed = await claim(
          tx,
          proof && document
            ? {
                renewalProofDocumentId: document.id,
                renewalReferenceNumber: proof.referenceNumber,
              }
            : {},
        );
        if (claimed.count === 0) throw new NothingClaimed();
        return claimed;
      });
    } catch (err) {
      if (err instanceof NothingClaimed) return { count: 0 };
      throw err;
    }
  }

  /** The name of a term's filing proof, and whether a file is held for it (`storageRef`). */
  findRenewalProofDocument(
    documentId: string,
  ): Promise<{ id: string; fileName: string; storageRef: string } | null> {
    return this.prisma.client.document.findUnique({
      where: { id: documentId },
      select: { id: true, fileName: true, storageRef: true },
    });
  }

  /**
   * 🔴 OWNER DECISION 128 — THE STANDING DECLARATION, written once for a term.
   *
   * A plain `create`. The uniqueness is the database's («مرة واحدة»), so a second attempt raises
   * P2002 and the service turns it into a 409 — rather than this reading first and racing, which
   * is `race-safe-invariants.md`'s whole subject.
   *
   * ⛔ There is no update and no delete here, and there must never be: the table's triggers refuse
   * both under every permission, so a method offering one would be a lie that fails at runtime.
   */
  createRenewalDeclaration(input: {
    brokerLicenseId: string;
    declarationTextShown: string;
    permissionCode: string;
    actorUserId: string;
    actorNameShown: string;
    networkAddress: string | null;
  }) {
    return this.prisma.client.licenseRenewalDeclaration.create({
      data: input,
    });
  }

  /** The declaration on a term, or null. Used by the screen, never by the gate — the gate gets its
   *  boolean from `findTerms`'s `include` without a second round trip. */
  findRenewalDeclaration(brokerLicenseId: string) {
    return this.prisma.client.licenseRenewalDeclaration.findUnique({
      where: { brokerLicenseId },
    });
  }

  /*
   * `markLapsed` IS GONE. It flipped `BrokerLicense.status` to `'lapsed'` — a two-value marker with
   * no basis, no date, no decision reference and no letter — and that column is dropped. The office
   * records a regulator's decision through `RegulatoryActionRepository.create` now, which is the one
   * home for "has the regulator stopped this office".
   */
}
