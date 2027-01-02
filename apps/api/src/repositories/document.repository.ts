import { createHash } from 'node:crypto';
import { Injectable } from '@nestjs/common';
import type { DataClassification, Document, DocumentCategory } from '@ibms/db';
import type { TenantTransactionClient } from '../prisma/tenant-scope.extension';
import { PrismaService } from '../prisma/prisma.service';
import { filePaper } from '../modules/paper/file-paper';

export interface CreateDocumentVersionInput {
  policyId: string | null;
  customerId: string | null;
  category: DocumentCategory;
  classification: DataClassification;
  paperId: string;
  versionNumber: number;
  previousVersionId: string;
  uploadedByUserId: string;
}

export interface DocumentFilter {
  policyId?: string;
  customerId?: string;
  category?: DocumentCategory;
  classification?: DataClassification;
}

/**
 * Process 70 (backlog Part C #70, Domain H) — the standalone `Document`
 * module. `Document` (Part 4.2, the electronic Insurance File) pre-exists
 * with three prior writers (Policy issuance/attach, Claim documentation,
 * Customer onboarding) that each only ever create a version-1 row — none
 * creates a second version, unlocks the default deletion lock, or deletes a
 * row. This repository is that first real writer for those three actions.
 */
@Injectable()
export class DocumentRepository {
  constructor(private readonly prisma: PrismaService) {}

  findById(id: string): Promise<Document | null> {
    return this.prisma.client.document.findUnique({ where: { id } });
  }

  /**
   * 🔴 OWNER DECISION 142 — STORE AN ISSUED INSURANCE CERTIFICATE: the row AND its bytes, in one
   * transaction.
   *
   * «كل شهادة تأمين تصدر تُحفَظ ملفاً في النظام بسطر في جدول الملفات.»
   *
   * ## WHY ONE TRANSACTION AND NOT TWO WRITES
   *
   * The two halves mean nothing apart. A `Document` with no `DocumentContent` is exactly what
   * every row in this product already is — a pointer with nothing behind it — so a half-written
   * certificate would be indistinguishable from an uploaded one, and the screen would offer a
   * download that 404s. `DocumentContent` is append-only by trigger, so the failed half cannot be
   * repaired afterwards either: there is no UPDATE path to fill the bytes in later.
   *
   * ## THE STAMP IS PASSED IN, NEVER DERIVED HERE
   *
   * OWNER DECISION 128 + 136 §6. `issuedUnderStudyLicenseId` is decided ONCE, by the licence gate,
   * at the instant the act was permitted — see `LicenseGateService.assertMayPractise`. Deriving it
   * here would read the licence at a second instant, and an office whose new certificate landed
   * between the two reads would store a certificate stamped with a term it was no longer under.
   *
   * ## `storageRef` CARRIES THE ROW'S OWN ID, AND THAT IS NOT A PLACEHOLDER
   *
   * The column is NOT NULL and is an object-storage key supplied by the uploader everywhere else.
   * Nothing uploaded this, so there is no key. It carries `db:documentContent/<id>` — which says
   * truthfully where the bytes are, and is the string a storage migration (§3) will rewrite when
   * the hosting decision lands. ⛔ An empty string would have read as «uploaded, key unknown».
   */
  async storeIssuedCertificate(input: {
    policyId: string;
    fileName: string;
    uploadedByUserId: string;
    bytes: Buffer;
    contentType: string;
    sha256: string;
    /**
     * 🔴 OWNER DECISION 149 — the digest of what this certificate SHOWS (the rendered HTML),
     * never of the bytes. See the column's own comment in `schema.prisma`; the two digests
     * answer different questions and conflating them is the defect message 44 shipped once.
     */
    issuedFactsSha256: string;
    issuedUnderStudyLicenseId: string | null;
  }): Promise<Document> {
    /*
     * 🔴 IDEMPOTENT ON THE DIGEST, AND THE REASON IS A DEFECT THE e2e FOUND.
     *
     * `GET /policies/:id/certificate` is a **GET that writes**. Measured 2026-11-16: the existing
     * suite reads that route four times for one policy — a manager, the owner, an explicit `EN`
     * override — and the first version of this method created a `Document` row on every one of
     * them. Two rows for one certificate, and in production a customer refreshing the page would
     * leave a trail of identical records in a table an inspector reads.
     *
     * 🔴 AND THE DIGEST CANNOT BE THE KEY, WHICH THE SAME e2e PROVED ON THE NEXT RUN. The first
     *   fix keyed idempotency on `sha256` — and two sequential GETs of the SAME certificate still
     *   produced two rows, because **the rendered PDF is not byte-stable**: Chromium stamps a
     *   creation date into it, so hashing the output identifies the RENDER rather than the
     *   certificate. A digest is the right identity for «are these bytes what I stored» and the
     *   wrong one for «is this the same document».
     *
     * ⟶ THE KEY IS (policy, file name), and the file name now carries the LANGUAGE. That is what
     *   actually distinguishes two legitimate certificates: the Arabic and the English renders are
     *   genuinely two documents a customer may hold, and two downloads of the same one are not.
     *
     * ⛔ THIS IS NOT A CACHE. The existing row is returned unchanged — including its stamp — which
     * is what makes decision 142 §٥ criterion 2 hold: a certificate first issued while the renewal
     * was under study keeps that stamp when it is downloaded again a year later, rather than
     * acquiring an unstamped twin that contradicts it.
     *
     * ⚠️ AND THE «GET THAT WRITES» IS REPORTED RATHER THAN REDESIGNED. Whether handing the same
     * certificate over twice is one issuance or two is the owner's question, not an engineering
     * one; this shape is correct under either answer, because under both there is exactly one
     * stored file per distinct certificate.
     *
     * ## 🔴 OWNER DECISION 149 — AND (policy, file name) WAS NOT ENOUGH EITHER
     *
     * «إذا تغيّرت الوثيقة ثم طُلبت شهادتها من جديد حُفظت الشهادة الجديدة بجانب القديمة، وإذا لم
     *  يتغيّر شيء بقيت نسخة واحدة.»
     *
     * The key above is stable across a CHANGE to the policy: an endorsement that moves the sum
     * insured produces the same policy and the same file name, so the customer was handed a new
     * certificate and the stored copy stayed the first one — a paper in the world with no record
     * of it here, which is the state decision 142 exists to end.
     *
     * ⟶ THE KEY IS (policy, category, file name, FACTS DIGEST), and the facts digest is taken
     *   over the rendered HTML. Decision 149 §٤ rules out the PDF digest by name, and it is
     *   right to: the rendered PDF is not byte-stable, so it identifies the render.
     *
     * ⛔ AND A MATCH IS STILL RETURNED UNCHANGED — the first copy is never modified and never
     *   deleted by the second (criterion 3). Each row keeps the stamp it was given at ITS own
     *   issuance (criterion 4), because the stamp is written once here and there is no update
     *   path for it anywhere.
     *
     * ⚠️ A ROW WHOSE `issuedFactsSha256` IS NULL CANNOT MATCH, BY CONSTRUCTION. NULL means
     * «stored before decision 149» and nothing recorded what it showed, so the system cannot
     * prove nothing changed — and this decision's whole subject is that a certificate handed
     * over has a stored copy. The first download after this lands stores one row beside such a
     * certificate; every download after that matches. Measured 2026-11-17: dev holds 0 of those
     * rows and db-test holds 18, all cumulative e2e residue.
     */
    const already = await this.prisma.client.document.findFirst({
      where: {
        policyId: input.policyId,
        category: 'CERTIFICATE_OF_INSURANCE',
        fileName: input.fileName,
        content: { is: { issuedFactsSha256: input.issuedFactsSha256 } },
      },
    });
    if (already !== null) return already;

    /*
     * The copy this one stands beside, if any — the LATEST certificate for this policy and file
     * name. `Document` already carries a version chain (`versionNumber`, `previousVersionId`),
     * so decision 149's «بجانب القديمة» is recorded in the schema's own shape rather than as two
     * unrelated rows a reader has to order by `createdAt` and hope.
     */
    const latest = await this.prisma.client.document.findFirst({
      where: {
        policyId: input.policyId,
        category: 'CERTIFICATE_OF_INSURANCE',
        fileName: input.fileName,
        nextVersion: null,
      },
      orderBy: { versionNumber: 'desc' },
    });

    return this.prisma.client.$transaction(async (tx) => {
      const document = await tx.document.create({
        data: {
          policyId: input.policyId,
          category: 'CERTIFICATE_OF_INSURANCE',
          versionNumber: (latest?.versionNumber ?? 0) + 1,
          previousVersionId: latest?.id ?? null,
          /*
           * A certificate names the customer, the insurer, the line and the sums insured. It is
           * handed to a third party on purpose, which is NOT the same as being public: the stored
           * copy sits in the office's own file. CONFIDENTIAL is the same level the policy
           * documents beside it carry, and `sensitive-data-handling.md` is what forbids reaching
           * lower.
           */
          classification: 'CONFIDENTIAL',
          fileName: input.fileName,
          storageRef: 'db:documentContent/pending',
          uploadedByUserId: input.uploadedByUserId,
          /* ⛔ NOT set to false anywhere. Decision 142 §5 criterion 5 — no route deletes a
           * certificate — and retention is module 11's question (§4), unanswered, so nothing is
           * destroyed until she rules. The column defaults to true; it is stated here because a
           * default is a fact about the schema and this is a fact about the decision. */
          deletionLocked: true,
          issuedUnderStudyLicenseId: input.issuedUnderStudyLicenseId,
        },
      });
      await tx.documentContent.create({
        data: {
          documentId: document.id,
          /*
           * ⚠️ `Uint8Array`, NOT `Buffer`. Prisma maps `Bytes` to `Uint8Array`, and a `Buffer`
           * is only structurally assignable when its backing store is an `ArrayBuffer` — the
           * compiler refuses it because a `Buffer` may sit on a `SharedArrayBuffer`. Copying the
           * view is also the honest thing here: the row must not alias a pooled buffer the
           * renderer may reuse.
           */
          bytes: new Uint8Array(input.bytes),
          byteSize: input.bytes.byteLength,
          contentType: input.contentType,
          sha256: input.sha256,
          issuedFactsSha256: input.issuedFactsSha256,
        },
      });
      return tx.document.update({
        where: { id: document.id },
        data: { storageRef: `db:documentContent/${document.id}` },
      });
    });
  }

  /**
   * 🔴 OWNER DECISION 142 criterion 1 — «ويُقرأ كما صدر». The bytes back, with their digest.
   *
   * Returned together DELIBERATELY: the digest is only evidence if it travels with the bytes it
   * was taken over. A caller handed the bytes from here and the digest from a second read could
   * compare two different moments and call it proof.
   */
  async findStoredContent(documentId: string): Promise<{
    bytes: Buffer;
    contentType: string;
    sha256: string;
    byteSize: number;
    encryptionKeyId: string | null;
  } | null> {
    const row = await this.prisma.client.documentContent.findUnique({
      where: { documentId },
      select: {
        bytes: true,
        contentType: true,
        sha256: true,
        byteSize: true,
        encryptionKeyId: true,
      },
    });
    if (row === null) return null;
    return { ...row, bytes: Buffer.from(row.bytes) };
  }

  findMany(filter: DocumentFilter): Promise<Document[]> {
    return this.prisma.client.document.findMany({
      where: {
        policyId: filter.policyId,
        customerId: filter.customerId,
        category: filter.category,
        classification: filter.classification,
        // Owner decision 215: not this register's to list — see `SERVED_BY_THEIR_OWN_ROUTES`.
        NOT: { category: { in: [...SERVED_BY_THEIR_OWN_ROUTES] } },
      },
      orderBy: { createdAt: 'desc' },
    });
  }

  /**
   * THE DOCUMENT PICKER's source — owner decision 41, module 0-ب's screen pass.
   *
   * Matches on `fileName` alone, which is the only human-readable field on the model. `take` is a
   * REQUIRED argument rather than defaulted, on the established picker shape: a bound that a caller can
   * forget is a bound that eventually returns the register.
   *
   * The select is deliberately narrow — an id, the name, and the two facts that tell two matches apart.
   * `storageRef`, `classification` and the uploader are NOT returned: a chooser is a way to name a
   * record, and `GET /documents/:id` is where its contents are read under the same permission.
   */
  searchForPicker(
    term: string,
    take: number,
  ): Promise<
    {
      id: string;
      fileName: string;
      category: DocumentCategory;
      versionNumber: number;
    }[]
  > {
    return this.prisma.client.document.findMany({
      where: {
        fileName: { contains: term, mode: 'insensitive' },
        // Owner decision 215: a file name is a fact about the form or the agreement it belongs
        // to, so the picker does not find it for a reader who may hold neither code.
        NOT: { category: { in: [...SERVED_BY_THEIR_OWN_ROUTES] } },
      },
      select: {
        id: true,
        fileName: true,
        category: true,
        versionNumber: true,
      },
      // A TOTAL order — `fileName` is far from unique here (forty policies carry a "policy.pdf"), so it
      // cannot carry one alone and the row id is the tie-break. The `findActiveUserIdsWithPermission`
      // lesson: a consumer reading the first row imposes an ordering requirement nothing type-checks.
      orderBy: [{ fileName: 'asc' }, { id: 'asc' }],
      take,
    });
  }

  /**
   * 🔴 OWNER DECISION 142 §٥ CRITERION 5 — DOES THIS SYSTEM HOLD THE FILE ITSELF?
   *
   * The existence question only, never the bytes: a `DocumentContent` row may be up to 2 MiB
   * and this is a guard, not a read. `findStoredContent` beside it is the read.
   *
   * ⛔ THE TEST IS THE CONTENT, NOT THE CATEGORY, and the reason is that the database already
   * decided it: `DocumentContent_documentId_fkey` is `ON DELETE RESTRICT`, so the row Postgres
   * refuses to delete is exactly the row that has content — measured 2026-11-18, SQLSTATE 23001
   * naming that constraint. A category test would refuse a set the database does not and permit
   * a set it does: the day a second kind of document gains stored bytes (decision 142 §٣ says
   * the storage service arrives with the hosting decision), the category test would wave it
   * through and the FK would answer 500.
   */
  async hasStoredContent(documentId: string): Promise<boolean> {
    const content = await this.prisma.client.documentContent.findUnique({
      where: { documentId },
      select: { documentId: true },
    });
    return content !== null;
  }

  /** A document has a successor once some row's `previousVersionId` points
   * at it — `previousVersionId` is `@unique`, so at most one exists. */
  async hasSuccessor(id: string): Promise<boolean> {
    const successor = await this.prisma.client.document.findFirst({
      where: { previousVersionId: id },
      select: { id: true },
    });
    return successor !== null;
  }

  /** `ClaimDocument.documentId` carries `ON DELETE RESTRICT` — this is a
   * pre-check for a clear 409 message; the DB constraint is the backstop if
   * a race slips past it. */
  async hasClaimLink(id: string): Promise<boolean> {
    const link = await this.prisma.client.claimDocument.findFirst({
      where: { documentId: id },
      select: { id: true },
    });
    return link !== null;
  }

  createVersion(input: CreateDocumentVersionInput): Promise<Document> {
    return this.prisma.client.$transaction((tx) => filePaper(tx, input));
  }

  /** Status-conditional: only flips a row that is still locked, so a
   * concurrent second override 0-matches instead of racing
   * (race-safe-invariants.md). Returns `null` when 0 rows matched. */
  async setDeletionOverride(
    id: string,
    actorUserId: string,
  ): Promise<Document | null> {
    const result = await this.prisma.client.document.updateMany({
      where: { id, deletionLocked: true },
      data: { deletionLocked: false, deletionOverrideByUserId: actorUserId },
    });
    if (result.count === 0) return null;
    return this.findById(id);
  }

  /** Status-conditional delete: only removes a row that is unlocked, so a
   * document re-locked (or never unlocked) concurrently is never deleted out
   * from under an in-flight override. Returns `true` iff a row was removed.
   *
   * `Document_previousVersionId_fkey` is `ON DELETE SET NULL`, not
   * `RESTRICT` — the DB will NOT stop a delete that orphans a successor.
   * `hasSuccessor` must be checked by the caller before calling this; that
   * application-level guard is the only defense here, a documented,
   * deliberate limitation (see `document-management.md`). */
  async deleteIfUnlocked(id: string): Promise<boolean> {
    const result = await this.prisma.client.document.deleteMany({
      where: { id, deletionLocked: false },
    });
    return result.count === 1;
  }

  classificationsByPolicyId(
    policyId: string,
  ): Promise<{ classification: DataClassification }[]> {
    return this.prisma.client.document.findMany({
      where: { policyId },
      select: { classification: true },
    });
  }
}

/**
 * The categories stored here and served ONLY from their own routes, under their own codes
 * (owner decision 215). The generic document register neither lists, finds, serves, versions
 * nor deletes them.
 */
export const SERVED_BY_THEIR_OWN_ROUTES: ReadonlySet<DocumentCategory> =
  new Set<DocumentCategory>([
    'INSURER_FORM_SOURCE',
    'INSURER_AGREEMENT_SIGNED_COPY',
    // Module 6 item 14 — a cover note's stamped file is read by whoever may read cover notes,
    // which is not the set that holds `document.read`.
    'COVER_NOTE',
    // MODULE 10 item 11 — a claim's uploaded papers are read through the claim's own routes:
    // the claim's readers for an ordinary paper, and only a holder of
    // `claim.medical-document.read` for a medical one. `document.read` is neither set.
    'CLAIM_PAPER',
    'CLAIM_MEDICAL_PAPER',
    // MODULE 13 — the papers of a customer's move between brokers, of a co-brokerage agreement
    // and of a licence wind-down are read through their own routes, each under its own code.
    'BROKER_RELATIONSHIP_PAPER',
    'CO_BROKERAGE_PAPER',
    'LICENSE_WIND_DOWN_CONSENT',
    // MODULE 3 item 5 — read only through the customer's disability route.
    'CUSTOMER_MEDICAL_REPORT',
    // MODULE 15 — the papers of the anti-money-laundering programme are read through their own
    // routes under `aml.program.*`. 🔴 And the filled copy of the Unit's form (art. 16/ج — no
    // tipping off) is read ONLY by a holder of `suspicion.manage`, through the suspicion
    // register's own route: its name alone is a fact about a notice to the Unit.
    'AML_OFFICER_NON_OBJECTION',
    'AML_RISK_ASSESSMENT',
    'SUSPICION_UNIT_FORM',
    // MODULE 4 — the customer's signed mandate, read through the mandate's own route.
    'SIGNED_MANDATE',
    // MODULE 12 — a training certificate is read by the training register's readers; a paper of
    // the regulatory records by the readers of that record; and a letter to or from the Central
    // Bank ONLY by a holder of `regulator-correspondence.read` (item 13). `document.read` is
    // none of those sets.
    'TRAINING_CERTIFICATE',
    // Module 16 — opened from the employee's own file, under its own codes.
    'EMPLOYEE_FILE_PAPER',
    'REGULATORY_RECORD_PAPER',
    'REGULATOR_CORRESPONDENCE',
    // Uploaded and named by no act yet: it belongs to nobody's file, so it is on no list.
    'UNFILED_PAPER',
    // MODULE 19, PART 2 — a company's policy file before it is issued: opened on the request alone.
    'COMPANY_PORTAL_PAPER',
    // CLOSING STAGE 1 — the file of an office's form, the signed copy and the attachments of a filled
    // one, and the papers of the privacy records: each through its own record, under its own codes.
    'OFFICE_FORM_SOURCE',
    'SIGNED_FORM',
    'FORM_ATTACHMENT',
    'PRIVACY_PAPER',
    // A customer's identity card is opened by whoever may read that customer, never by `document.read`.
    'CUSTOMER_PAPER',
    // Module 11 — a copy of the whole office, opened only by whoever may take one.
    'OFFICE_DATA_EXPORT',
    // Module 8 — the bank's statement and the papers of the movements, each read from its own record.
    'TRUST_ACCOUNT_STATEMENT',
    'MONEY_PAPER',
    // CLOSING STAGE 1 — the papers of the office's privacy work, each opened from its own record.
    'PRIVACY_PAPER',
  ]);

/**
 * 🔴 OWNER DECISION 215 — «STORE IT THE WAY CERTIFICATES ARE STORED TODAY… DO NOT BUILD A SECOND
 * STORE». Measured first (24 December): an issued certificate is ONE `Document` row and ONE
 * `DocumentContent` row holding the bytes, their length, their type and their SHA-256, written
 * in one transaction, append-only, tenant-isolated, capped at 2 MiB by a CHECK
 * (`storeIssuedCertificate` above). This writes exactly those two rows for a file a person
 * UPLOADED — an insurer's Word form, an agreement's signed copy — and nothing else.
 *
 * It takes the caller's transaction on purpose: the file and the record that points at it (a form
 * version, an agreement row) are written together or not at all, so there is never a stored file
 * that nothing references — and these rows cannot be deleted afterwards to tidy one up.
 *
 * ⚠️ «KEEP IT MOVABLE WHEN HOSTING IS DECIDED»: nothing outside this file knows where the bytes
 * are. `storageRef` says `db:documentContent/<id>`, readers call `findStoredContent`, and a
 * move to object storage changes those two and the one certificate writer — no caller.
 */
export const STORED_FILE_MAX_BYTES = 2 * 1024 * 1024;

export async function storeUploadedFile(
  tx: TenantTransactionClient,
  input: {
    category:
      | 'INSURER_FORM_SOURCE'
      | 'INSURER_AGREEMENT_SIGNED_COPY'
      | 'COVER_NOTE'
      | 'CLAIM_PAPER'
      | 'CLAIM_MEDICAL_PAPER'
      | 'BROKER_RELATIONSHIP_PAPER'
      | 'CO_BROKERAGE_PAPER'
      | 'LICENSE_WIND_DOWN_CONSENT'
      | 'CUSTOMER_MEDICAL_REPORT'
      | 'AML_OFFICER_NON_OBJECTION'
      | 'AML_RISK_ASSESSMENT'
      | 'SUSPICION_UNIT_FORM'
      | 'SIGNED_MANDATE'
      | 'TRAINING_CERTIFICATE'
      | 'EMPLOYEE_FILE_PAPER'
      | 'REGULATORY_RECORD_PAPER'
      | 'REGULATOR_CORRESPONDENCE'
      | 'BROKER_LICENSE_CERTIFICATE'
      | 'INSURER_LICENSE_CERTIFICATE'
      | 'OTHER'
      | 'UNFILED_PAPER'
      | 'OFFICE_DATA_EXPORT'
      | 'TRUST_ACCOUNT_STATEMENT'
      | 'OFFICE_FORM_SOURCE';
    /** CONFIDENTIAL unless named: a medical paper is stored HIGHLY_CONFIDENTIAL. */
    classification?: 'INTERNAL' | 'CONFIDENTIAL' | 'HIGHLY_CONFIDENTIAL';
    fileName: string;
    contentType: string;
    bytes: Buffer;
    /** The key `bytes` is already encrypted under; absent for a file stored as it arrived. */
    encryptionKeyId?: string;
    uploadedByUserId: string;
  },
): Promise<Document> {
  if (
    (input.category === 'CUSTOMER_MEDICAL_REPORT' ||
      input.category === 'OFFICE_DATA_EXPORT' ||
      input.category === 'TRUST_ACCOUNT_STATEMENT') &&
    input.encryptionKeyId === undefined
  ) {
    throw new Error(`${input.category} is stored encrypted or not at all.`);
  }
  const document = await tx.document.create({
    data: {
      category: input.category,
      classification: input.classification ?? 'CONFIDENTIAL',
      fileName: input.fileName,
      storageRef: 'db:documentContent/pending',
      uploadedByUserId: input.uploadedByUserId,
      deletionLocked: true,
    },
  });
  await tx.documentContent.create({
    data: {
      documentId: document.id,
      bytes: new Uint8Array(input.bytes),
      byteSize: input.bytes.byteLength,
      encryptionKeyId: input.encryptionKeyId ?? null,
      contentType: input.contentType,
      sha256: createHash('sha256').update(input.bytes).digest('hex'),
    },
  });
  return tx.document.update({
    where: { id: document.id },
    data: { storageRef: `db:documentContent/${document.id}` },
  });
}
