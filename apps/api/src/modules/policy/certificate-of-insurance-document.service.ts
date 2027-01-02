import { Injectable, UnprocessableEntityException } from '@nestjs/common';
import { PolicyService } from './policy.service';
import { coverageFigureEntries } from './policy.config';
import { DocumentTemplateRepository } from '../../repositories/document-template.repository';
import { PdfRendererService } from '../document-generation/pdf-renderer.service';
import type { DocumentLanguage } from '../document-generation/document-html.util';
import { buildCertificateOfInsuranceHtml } from './certificate-of-insurance.template';
import type { AuthenticatedUser } from '../auth/auth.types';
import { resolveInsurerNamePair } from '../../repositories/insurer-identity';
import { insuranceLineNameAr } from '../../repositories/insurance-line-names';
import { LicenseGateService } from '../compliance-risk/license-gate.service';
import { createHash } from 'node:crypto';
import { DocumentRepository } from '../../repositories/document.repository';
import { OrganizationRepository } from '../../repositories/organization.repository';
import { scheduleInForce } from './policy-content.config';
import { todayInJordan } from '../regulatory-returns/regulatory-shared';
import { refusal } from '../../common/domain-refusal-codes';

const CERTIFICATE_OF_INSURANCE_TEMPLATE_TYPE = 'certificate_of_insurance';

/**
 * 🔴 OWNER DECISION 153 RULING 1 — THE FILE NAME CARRIES THE POLICY NUMBER, NOT THE uuid.
 *
 * The walk downloaded `certificate-of-insurance-ced189b0-6b28-4265-828b-9f1fdf0e9785-AR.pdf`.
 * Her §٦ criterion 2 is «ولا تحمل رقماً داخلياً», and a file name is part of what the customer
 * receives — it is what the document is called on their desk.
 *
 * ## 🔴 AND SANITISING IT IS LOAD-BEARING, NOT TIDINESS
 *
 * The caller places this straight into an HTTP header — `disposition: attachment;
 * filename="${fileName}"` (`policy.controller.ts:134`). The uuid it used to carry could not
 * contain a quote or a newline; `policyNumber` is FREE TEXT, 2–120 characters, trimmed, with **no
 * character restriction whatever** (`record-policy-issuance.dto.ts:58-63` — `@IsString`,
 * `@MinLength(2)`, `@MaxLength(120)` and nothing else). So an office typing `2026/014` would put
 * a path separator in a file name, and one typing a quote or a CR would break the header.
 *
 * ⟶ Measured before being treated as a hazard: **0 of 805 policy numbers across both databases
 *   contain a character outside `[A-Za-z0-9._-]`** (dev 99, db-test 706; longest 31). So nothing
 *   in the product writes one today — and the sanitiser is what keeps that true of a real office
 *   rather than of a seed.
 *
 * ## AND WHERE THERE IS NO NUMBER, THE SEGMENT IS SIMPLY ABSENT
 *
 * `Policy.policyNumber` is nullable in the schema, so this has to answer. ⛔ It does NOT fall
 * back to the uuid — that is the thing being removed — and ⛔ it does not invent a token, which
 * would be a word nobody ratified. The segment is omitted and the policy's own id still keys the
 * stored row (`storeIssuedCertificate` matches on `policyId` + file name + facts digest), so two
 * policies can never collide on it.
 *
 * ⚠️ MEASURED: the branch is unreachable on a path that produces a certificate. 0 of 99
 * certifiable policies on dev and 0 of 674 on db-test lack a number — a policy with no schedule
 * or a CANCELLED/EXPIRED one is refused 422 above, and every policy that survives that has one.
 * The 509 db-test policies without a number are all in the refused set.
 */
export function certificateFileName(
  policyNumber: string | null,
  language: DocumentLanguage,
): string {
  const safe = (policyNumber ?? '').replace(/[^A-Za-z0-9._-]+/g, '-');
  const trimmed = safe.replace(/^-+|-+$/g, '');
  return trimmed
    ? `certificate-of-insurance-${trimmed}-${language}.pdf`
    : `certificate-of-insurance-${language}.pdf`;
}

/*
 * 🔴 OWNER DECISION 136(أ) — THE RENEWAL STAMP IS NEVER PRINTED ON THIS DOCUMENT, AND THAT IS A
 * RULING RATHER THAN A DEFERRAL.
 *
 * «صدرت والتجديد قيد الدراسة» shows on every SCREEN that displays a record issued while the
 * office's renewal was under study, and in that record's own log. It is not printed on paper the
 * customer receives — this certificate, the policy schedule summary, or the recommendation report.
 * Her reason is in the decision: no provision of Instructions No. 9 of 2026 and nothing in the
 * adviser's written opinion requires the customer to be told on the page, and art. 19/c already
 * protects them on the premium — so printing it would be an assertion on a customer's document
 * with no source behind it.
 *
 * ⟶ Reopened only by a Central Bank text, the signed legal opinion, or a ruling of hers.
 *
 * ## 🔴 AND A MEASUREMENT THAT CONTRADICTS THE PREMISE OF THE STAMP ITSELF — 2026-11-15
 *
 * Decision 136 §6 and message 40 §1.2 both say the certificate is stamped on «the `Document` row
 * that the `ISSUE_CERTIFICATE` act creates». **There is no such row.** Measured: this service
 * renders a PDF and returns a buffer, the route returns a `StreamableFile`, and nothing here
 * writes a `Document`, an audit entry, or any other record — and the same is true of the policy
 * schedule summary and the recommendation report. On dev the `Document` table holds only
 * `APPLICATION_PROPOSAL`, `BROKER_LICENSE_CERTIFICATE`, `INSURER_LICENSE_CERTIFICATE` and
 * `OTHER`; there is not one certificate-of-insurance row, because the act has never created one.
 *
 * ⛔ So the sixth issuance act has NOTHING TO STAMP, and that is an owner decision rather than an
 * engineering one: persisting certificates is a new capability (object storage, a category, a
 * classification, a retention consequence), not a column. Reported in message 40's report;
 * `docs/module-1-decision-128-sizing.md` carries the shape of the other five.
 *
 * ## ✅ AND SHE ANSWERED IT — OWNER DECISION 142, 2026-11-15. NOT BUILT YET.
 *
 * «كل شهادة تأمين تصدر تُحفَظ ملفاً في النظام بسطر في جدول الملفات، وذلك السطر يحمل ختم «صدرت
 * والتجديد قيد الدراسة».» So the certificate IS persisted: one `Document` row per issued
 * certificate, linked to its policy, carrying the stamp, readable back exactly as issued, and no
 * route deletes it (`deletionLocked` stays true).
 *
 * 🔴 AND A SECOND MEASUREMENT MADE THE SHAPE HARDER THAN A ROW. `Document.storageRef` is supplied
 * by the UPLOADER (`document.service.ts`, `create-document-version.dto.ts`) — **no service in
 * this API stores bytes at all.** Every `Document` row today is a pointer with nothing behind it.
 * ⟶ Her ruling: the bytes live in the DATABASE until a storage service exists, and move when
 * storage is built with the hosting decision.
 *
 * ✅ BUILT 2026-11-16, WITH decision 128's stamp, because it ships whole or not at all.
 *
 * Issuing a certificate now writes ONE `Document` row (`CERTIFICATE_OF_INSURANCE`, linked to its
 * policy, `deletionLocked`) and ONE `DocumentContent` row holding the bytes and their sha256, in
 * one transaction — see `DocumentRepository.storeIssuedCertificate` for why the two halves mean
 * nothing apart. The row carries `issuedUnderStudyLicenseId` exactly as the licence gate decided
 * it at the moment the act was permitted, so the stamp is STAMPED rather than derived, and it
 * survives the new certificate arriving.
 *
 * Retention was decision 142 §4 and is answered by owner decision 224/5: a certificate follows the
 * policy it belongs to. No route removes one; it goes with its customer's approved erasure
 * (`erase_under_rule`), which removes the file and leaves the row that says there was one.
 */

/** Built-in fallback boilerplate — used whenever no
 * `certificate_of_insurance` `DocumentTemplate` row exists yet.
 * Byte-identical to the real seed row
 * (`packages/db/prisma/seed-data/document-templates.ts`) so the two
 * never silently diverge — the same guarantee every earlier item #7
 * document type already established. */
const FALLBACK_BODY_EN =
  'This certificate is issued as a summary of coverage currently in ' +
  'force and is not evidence of a contract of insurance — the policy ' +
  'wording governs. Please contact us promptly if any detail below ' +
  'does not match your requirements.';
const FALLBACK_BODY_AR =
  'تصدر هذه الشهادة كملخص للتغطية السارية حالياً وليست دليلاً على عقد ' +
  'التأمين — تحكمها شروط الوثيقة. يرجى التواصل معنا فوراً في حال وجود ' +
  'أي تعارض بين ما ورد أدناه ومتطلباتكم.';

export interface GeneratedDocument {
  buffer: Buffer;
  fileName: string;
  /** OWNER DECISION 142 — the `Document` row this issuance created. Present only on the
   *  certificate, which is the only generated document this product stores. */
  documentId?: string;
}

@Injectable()
export class CertificateOfInsuranceDocumentService {
  constructor(
    private readonly policies: PolicyService,
    private readonly templates: DocumentTemplateRepository,
    private readonly pdfRenderer: PdfRendererService,
    private readonly licenseGate: LicenseGateService,
    /** OWNER DECISION 142 — where the issued certificate is stored. */
    private readonly documents: DocumentRepository,
    /**
     * 🔴 OWNER DECISION 153 RULING 2 — the issuing office's own name, for the certificate to
     * carry.
     *
     * `Organization` is the tenant rather than a tenant-scoped model, so `tenantScopeExtension`
     * does not filter this read — which is why it is addressed by `actor.organizationId` and
     * never by anything a caller can influence. The policy itself is tenant-scoped, so the
     * office holding it and the caller's own office are the same office.
     */
    private readonly organizations: OrganizationRepository,
  ) {}

  async generate(
    policyId: string,
    requestedLanguage: DocumentLanguage | undefined,
    actor: AuthenticatedUser,
  ): Promise<GeneratedDocument> {
    /*
     * ز.١ — ISSUING AN INSURANCE CERTIFICATE, blocked when the office may not practise.
     *
     * Gated even though this is a GET, because the ACT is what the owner named and the harm is
     * specific: this document exists to be handed to a third party — a landlord, a lender, a
     * regulator — who relies on it as proof of cover. An unlicensed broker certifying cover to
     * somebody outside the relationship is the harm, and it is irreversible once the certificate
     * is in their hands.
     *
     * It is the FIRST thing checked, before the visibility read, because the licence is the one
     * thing the caller cannot change by editing the request.
     *
     * The SCHEDULE SUMMARY beside it is deliberately NOT gated: that is the office's own record of
     * what it placed, which ز.٢ protects as work on existing business. The certificate is an
     * assertion to a third party; the summary is a statement to the customer about their own file.
     */
    /*
     * 🔴 THE RETURN VALUE IS THE STAMP — OWNER DECISION 128 + 136 §6, and it is decided HERE
     * rather than read again below.
     *
     * `assertMayPractise` answers «may this office act?» and «under what term?» in ONE read at
     * ONE instant. Re-reading the licence after the PDF renders would ask at a second instant, and
     * a certificate that landed in between would be stored under a term the office had already
     * left — the exact un-stamping decision 124's «stamped at creation, never derived» forbids.
     */
    const stamp = await this.licenseGate.assertMayPractise(
      'ISSUE_CERTIFICATE',
      async () => {
        // Art. 21/b/5 — LAZY, so the licence check keeps its documented place ahead of the
        // reads and costs no extra query unless the office actually has a partial suspension.
        const { policy } = await this.policies.getByIdWithCustomer(
          policyId,
          actor,
        );
        return policy;
      },
      undefined,
      undefined,
      { entity: 'Policy', entityId: policyId, actorUserId: actor.id },
    );

    // The SAME visibility read + data-availability gate the
    // policy-schedule-summary slice already established — see that
    // service's own comments for why. A certificate has nothing to
    // certify until Process 19 issuance records the first schedule
    // either.
    const { policy, customer } = await this.policies.getByIdWithCustomer(
      policyId,
      actor,
    );

    // Art. 8 — an endorsement dated ahead is already written and does not count yet.
    const schedule = scheduleInForce(policy.schedules, todayInJordan());
    if (!schedule) {
      throw new UnprocessableEntityException(
        refusal(
          'CERTIFICATE_NEEDS_AN_ISSUED_POLICY',
          `Policy ${policyId} has not yet been issued — there is no coverage to certify.`,
        ),
      );
    }

    // A `@code-reviewer` BLOCKER, fixed here: unlike the policy-schedule-
    // summary document (which only ever presents dates/figures neutrally
    // and explicitly DOES render a cancelled policy's last-closed
    // schedule as an "as at" historical snapshot —
    // policy-schedule-summary.template.ts's own header comment), THIS
    // document makes an unconditional, present-tense "currently in
    // force" attestation — and its own header comment says it is often
    // handed to a third party (a landlord, a regulator, a lender)
    // specifically to rely on as proof of active coverage. Refusing here
    // (the same 422 shape the data-availability gate above already
    // uses) is safer than inventing a new "historical certificate"
    // content shape with no established convention — a certificate of
    // insurance whose whole purpose is proving CURRENT cover has no
    // sourced meaning for a policy that no longer has any.
    if (policy.status === 'CANCELLED' || policy.status === 'EXPIRED') {
      throw new UnprocessableEntityException(
        refusal(
          'CERTIFICATE_COVERAGE_NOT_IN_FORCE',
          `Policy ${policyId} is ${policy.status} — coverage is no longer in force, so a certificate of insurance cannot be issued.`,
        ),
      );
    }

    const template = await this.templates.findByType(
      CERTIFICATE_OF_INSURANCE_TEMPLATE_TYPE,
    );

    const language: DocumentLanguage =
      requestedLanguage ?? customer.languagePreference;

    /*
     * 🔴 OWNER DECISION 153 RULING 2 — WHO ISSUED THIS.
     *
     * The office name comes from the tenant registry; the licence number comes from the STAMP,
     * which the licence gate already decided above at the instant the act was permitted. ⛔ The
     * licence is NOT read again here: that would ask at a second instant, and a certificate
     * issued between the two reads would name a term the office had already left — the same
     * argument `standingWithTerm`'s own comment makes about the id beside it.
     */
    const office = await this.organizations.findById(actor.organizationId);
    if (!office) {
      // Unreachable through the API: the caller's session resolves its Organization before any
      // handler runs (`JwtStrategy` rejects a token whose claim disagrees with its session), so
      // an authenticated actor whose office does not exist is not a state this product can be
      // in. Thrown rather than rendered with a blank issuer: a certificate that names no office
      // is the defect decision 153 ruling 2 exists to end, and silently producing one again
      // would be worse than refusing.
      throw new UnprocessableEntityException(
        refusal(
          'ISSUING_OFFICE_COULD_NOT_BE_READ',
          `The issuing office could not be read, so a certificate naming it cannot be produced.`,
        ),
      );
    }

    /*
     * THE INSURER'S AND THE LINE'S ARABIC NAMES, each from the ONE place that resolves it.
     *
     * `resolveInsurerNamePair` picks a SOURCE and reads BOTH names from it — ⛔ never coalesced
     * field by field, which once rendered the catalogue's Latin name beside the office's own
     * Arabic one. `insuranceLineNameAr` reads the catalogue join the policy already carries
     * (`POLICY_INCLUDE` selects both), so no query changed here.
     *
     * ⚠️ `policy.insurerId` remains the fallback for a policy with no insurer row, exactly as
     * before, and it has no Arabic — an id is not a name in either language.
     */
    const insurerPair = policy.insurer
      ? resolveInsurerNamePair(policy.insurer)
      : { name: policy.insurerId, nameAr: null };

    const html = buildCertificateOfInsuranceHtml(
      {
        customerLegalName: customer.legalName,
        insurerName: insurerPair.name,
        insurerNameAr: insurerPair.nameAr,
        policyNumber: policy.policyNumber,
        insuranceLine: policy.insuranceLine,
        insuranceLineAr: insuranceLineNameAr(policy),
        officeLegalName: office.legalName,
        officeLegalNameAr: office.legalNameAr,
        brokerLicenseNumber: stamp.currentLicenseNumber,
        inceptionDate: policy.inceptionDate,
        expiryDate: policy.expiryDate,
        currency: policy.currency,
        sumsInsured: coverageFigureEntries(schedule.sumsInsured),
        bodyEn: template?.bodyEn ?? FALLBACK_BODY_EN,
        bodyAr: template?.bodyAr ?? FALLBACK_BODY_AR,
      },
      language,
    );

    /*
     * 🔴 OWNER DECISION 149 — WHAT THE CERTIFICATE SHOWS, AS ONE DIGEST.
     *
     * Taken over the HTML and NOT over the rendered PDF, which §٤ of the decision rules out by
     * name: «ولا يُعتمَد على بصمة الملف (ملف الـPDF لا يخرج متطابقاً في كل مرة)». That is a
     * measured fact here, not a worry — Chromium stamps a creation date into the output, so two
     * renders of one certificate differ and a digest of the bytes identifies the RENDER.
     *
     * The HTML is deterministic and is a pure function of every fact above: the customer's legal
     * name, the insurer's name, the policy number, the insurance line, the inception and expiry
     * dates, the currency, every sum insured, the template body, and the language.
     *
     * ⛔ NOT a hand-written list of those fields. A list has to be revisited the day the template
     * renders one more fact, and the day it is not, a CHANGED certificate is recognised as the
     * old one and never stored — this decision's own failure, reintroduced silently. The
     * template's output cannot fall behind the template.
     */
    const issuedFactsSha256 = createHash('sha256').update(html).digest('hex');

    const buffer = await this.pdfRenderer.renderHtmlToPdf(
      html,
      'CERTIFICATE_OF_INSURANCE',
    );
    /*
     * 🔴 THE LANGUAGE IS IN THE FILE NAME, and it is load-bearing rather than cosmetic.
     *
     * It is part of what makes the stored row identifiable: `storeIssuedCertificate` keys on
     * (policy, file name, facts digest) — never on the PDF's digest, which is NOT byte-stable,
     * because Chromium stamps a creation date and a digest of the bytes identifies the render.
     * Without the language in the name, the Arabic and English certificates of one policy would
     * collide and the second language would silently return the first.
     *
     * ⚠️ CORRECTED 2026-11-17 (decision 149): this read «keys on (policy, file name)», which was
     * true for one day. The facts digest is the third part of the key and it is what makes a
     * certificate issued after an endorsement a SECOND stored copy rather than a silent match.
     *
     * It is also simply truer: both downloads used to arrive called the same thing.
     *
     * ⚠️ CORRECTED AGAIN 2026-11-19 (decision 153 ruling 1): the name carried the POLICY'S uuid
     * and now carries its NUMBER — see `certificateFileName` above for why sanitising it is
     * load-bearing rather than tidy. The language stays, for the reason this comment already
     * gives.
     *
     * 🔴 AND THIS MOVES THE STORAGE KEY, WHICH IS DECISION 149 WORKING RATHER THAN A DEFECT.
     * `storeIssuedCertificate` matches on (policy, file name, facts digest) and ALL THREE move
     * here — the name, and the digest, because the rendered HTML now carries the office and the
     * Arabic names. So the first certificate downloaded after this ships does not match the one
     * stored before it and is stored BESIDE it, which is «بجانب القديمة» exactly. ⚠️ It opens a
     * new version CHAIN rather than extending the old one, because the chain is keyed on
     * (policy, file name) and the name is part of what changed; the old row is untouched and
     * `deletionLocked`, so nothing is lost.
     */
    const fileName = certificateFileName(policy.policyNumber, language);

    /*
     * 🔴 OWNER DECISION 142 — STORED, AND STORED BEFORE IT IS HANDED OVER.
     *
     * The order is the decision. A certificate that reached the customer and failed to store
     * would be a document in the world with no record of it ever having been issued — which is
     * precisely the state this decision exists to end, and the state an inspector asking «what
     * did you issue while your renewal was under study?» would be misled by.
     *
     * ⟶ So a storage failure PROPAGATES. It is not caught and logged: the act has not happened.
     *
     * ⛔ AND THE STAMP IS NOT PRINTED ON THE BUFFER. Decision 136(أ) — the phrase never appears on
     * paper the customer receives. It is a column on the row, read by the screen that displays
     * the certificate, and nothing here touches the rendered bytes.
     */
    const document = await this.documents.storeIssuedCertificate({
      policyId: policy.id,
      fileName,
      uploadedByUserId: actor.id,
      bytes: buffer,
      contentType: 'application/pdf',
      /*
       * The digest of the bytes AS ISSUED — criterion 1's «ويُقرأ كما صدر» made checkable rather
       * than asserted. Taken over the same buffer that is returned below, so the two cannot be of
       * different things.
       */
      sha256: createHash('sha256').update(buffer).digest('hex'),
      issuedFactsSha256,
      issuedUnderStudyLicenseId: stamp.issuedUnderStudyLicenseId,
    });

    return { buffer, fileName, documentId: document.id };
  }
}
