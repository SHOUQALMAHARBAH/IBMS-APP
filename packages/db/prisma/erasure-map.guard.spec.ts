import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { Prisma } from "@prisma/client";
import { describe, expect, it } from "vitest";

/*
 * OWNER DECISION 239 — A NEW COLUMN THAT HOLDS WHAT A PERSON TYPED MUST NOT OUTLIVE THE CUSTOMER.
 *
 * `erase_under_rule` writes over the columns listed in `erasure_private.identity_column`, and a list
 * forgets. This reads the schema instead: every text, JSON or bytes column of every table that hangs on
 * a customer is either in that list or named below with why nothing of his stands in it. A column added
 * next month is in neither, and fails here by name.
 */
const MIGRATIONS = join(__dirname, "migrations");

/** The columns the function writes over: what the migrations put in its list, less what one took out. */
function columnsErased(): Set<string> {
  const sql = readdirSync(MIGRATIONS)
    .filter((d) => /^\d{14}_/.test(d))
    .map((d) => readFileSync(join(MIGRATIONS, d, "migration.sql"), "utf8"))
    .filter((text) => text.includes('"identity_column"'))
    .join("\n");
  const taken = [
    ...sql.matchAll(
      /DELETE FROM "erasure_private"\."identity_column" WHERE "tbl" LIKE '(\w+)%'/g,
    ),
  ].map((m) => m[1]);
  return new Set(
    [
      ...sql.matchAll(
        /\('(\w+)',\s*'(\w+)',\s*'(?:NAME|NULL|TEXT|KEY|LIST|JSON|ENC)'\)/g,
      ),
    ]
      .filter((m) => !taken.some((prefix) => m[1].startsWith(prefix)))
      .map((m) => `${m[1]}.${m[2]}`),
  );
}

/** A record of a colleague, an insurer or the office is not the customer's for pointing at one of them. */
const NOT_HIS: ReadonlySet<string> = new Set([
  "Branch",
  "BrokerLicense",
  "CombinedDutyAct",
  "DeclaredAct",
  "Department",
  "Document",
  "Employee",
  "Insurer",
  "InsurerAgreement",
  "InsurerMaster",
  "Organization",
  "Role",
  "User",
  "Vendor",
]);

/**
 * MODULE 19 PART 2 — what an insurance company received in its portal is the COMPANY's own record, and
 * the office's erasure does not reach it; the office stops seeing it instead (`officeErasedAt`). The
 * last two are the company's rows about its own policies.
 */
const THE_COMPANYS_OWN: ReadonlySet<string> = new Set([
  "GateRequest",
  "GateRequestEvent",
  "GateInformationRequest",
  "GateQuotation",
  "GateApplication",
  "GateApplicationResponse",
  "GatePolicy",
  "GateDelivery",
  "GateDocument",
  "GateChange",
  "GateTransfer",
  "GateTransferLine",
  "GateTransferAnswer",
  "GateTransferReturn",
  "GateRenewalNotice",
  "GateCompanyNotice",
  "CompanyChangeDraft",
  "CompanyPolicyDraft",
  "CompanyReceipt",
]);

const POINTS_AT_HIM: ReadonlySet<string> = new Set([
  "customerId",
  "insuredPersonId",
  "policyId",
  "claimId",
  "opportunityId",
  "invoiceId",
]);

type Model = Pick<Prisma.DMMF.Model, "name" | "fields">;

function tablesOfHis(models: readonly Model[]): Model[] {
  const his = new Set(["Customer"]);
  for (let before = 0; before !== his.size;) {
    before = his.size;
    for (const m of models) {
      if (THE_COMPANYS_OWN.has(m.name)) continue;
      const leads = m.fields.some(
        (f) =>
          (f.relationFromFields?.length ?? 0) > 0 &&
          his.has(f.type) &&
          !NOT_HIS.has(f.type),
      );
      // A bare id leads to him as surely as a relation does.
      const names = m.fields.some((f) => POINTS_AT_HIM.has(f.name));
      if (leads || (names && !NOT_HIS.has(m.name))) his.add(m.name);
    }
  }
  return models.filter((m) => his.has(m.name));
}

/** Every column of his tables that can hold words. An id holds none. */
function wordColumns(models: readonly Model[]): string[] {
  return tablesOfHis(models).flatMap((m) => {
    const links = new Set(m.fields.flatMap((f) => f.relationFromFields ?? []));
    return m.fields
      .filter(
        (f) =>
          f.kind === "scalar" &&
          ["String", "Json", "Bytes"].includes(f.type) &&
          !f.isId &&
          !links.has(f.name) &&
          !/Ids?$/.test(f.name),
      )
      .map((f) => `${m.name}.${f.name}`);
  });
}

const list = (reason: string, columns: string): [string, string][] =>
  columns
    .trim()
    .split(/\s+/)
    .map((c) => [c, reason]);

/** Not erased, and why. A reason is about what STANDS in the column, never about who may read it. */
const CARRIES_NOTHING_OF_HIS = new Map<string, string>([
  [
    "PartnerPayment.invoiceNumber",
    "the number another broker gave his own invoice to this office",
  ],
  ...list(
    "one of our own words or codes: a state, a kind, a currency, a field's or a table's name",
    `CustomerIdentifierCorrection.field CustomerIdentifierCorrection.kycStatusBefore Lead.source
     Prospect.sector Prospect.businessSize Prospect.productsOfInterest Prospect.status
     InsuredPerson.role ScreeningResult.listSource ScreeningResult.datasetVersion
     ScreeningResult.listAgeFindings ScreeningResult.trigger ScreeningRequest.providerName
     ScreeningRequest.datasetVersion ScreeningRequest.algorithmVersion ScreeningRequest.thresholds
     RFQInsurer.declineReasonCode Quotation.currency ClientDecision.evidenceType Policy.currency
     DeliveryRecord.method Endorsement.changeType Cancellation.basis
     Refund.approvalThresholdMatrixLevel Claim.causeOfLossCode Claim.responsePeriodSource
     ClaimDocument.docType PremiumTransaction.transactionType PremiumTransaction.currency
     Invoice.invoiceType Invoice.currency Receipt.method PaymentChannel.status
     PaymentChannel.ownerType PaymentChannel.channelType PaymentChannel.currency
     CommissionLedgerEntry.status ReconciliationException.status ClientFundsLedgerEntry.direction
     ServiceRequest.requestType ServiceRequest.status Complaint.category EscalationRecord.escalatedTo
     CustomerFeedback.context RetentionCase.status TransactionMonitoringAlert.patternType
     TransactionMonitoringAlert.sourceEntityType TransactionMonitoringAlert.status
     ScreeningMatch.entrySource ScreeningMatch.entryListProgram ScreeningMatch.algorithmVersion
     ScreeningMatch.matchType ScreeningMatch.status ConsentRecord.consentTextVersion
     ScreeningHoldRelease.conditions ScreeningHoldRelease.workflow
     ScreeningOperationWarning.entityType ScreeningOperationWarning.conditions
     SuspicionReportEvent.kind MandateLink.sendOutcome MandateWarning.entityType
     PrivacyNoticeDelivery.channel CustomerMessage.kind CustomerMessage.aboutEntityType
     RecordHistoryText.entityType RecordHistoryText.field
     RetentionExtension.consentDuration DataSubjectRequestOutcome.outcome
     MoneyMovement.currency MoneyMovement.rateSource Voucher.currency Voucher.rateSource Cheque.currency Cheque.rateSource Invoice.insurerShareRule Voucher.means ClaimMoneyAboveDecision.means
     PolicyContractContent.inceptionTime
     PolicyContractContent.lossReportingUnit PolicyIssuanceDeclaration.missing JournalLine.part JournalLine.currency
     DataSubjectRequestOutcome.touched`,
  ),
  ...list(
    "the name of a line, a kind of property or a category, from the office's or the shared list",
    `CrossSellOpportunity.gapLine Asset.assetType NeedsAssessment.recommendedCoverageLines
     InsuranceProgramLine.insuranceLine RFQ.insuranceLine Policy.insuranceLine
     MandateLine.nameShown MandateWarning.lineNameShown
     RetentionArchiveRetrieval.recordCategory RetentionExtension.recordCategory
     DataTransferRecord.sentBoxLabels DataTransferRecord.dataCategories
     DataSubjectRequest.retentionScheduleReference RetentionExtension.legislativeInstrument
     RetentionExtension.legislativeArticle ComparisonMatrix.missingInsurers`,
  ),
  ...list(
    "the name of a colleague, of a company's employee, of the office or of another broker",
    `RfqArticle15DExemption.chosenByNameShown
     CoBrokerageAgreement.otherBrokerName CoBrokerageAgreement.otherBrokerLicenseNumber
     LicenseWindDownArrangement.otherBrokerName LicenseWindDownArrangement.otherBrokerLicenseNumber
     SuspicionReport.unitNotifiedBy Mandate.officeNameShown Mandate.createdByNameShown
     MandateEvent.actorNameShown MandateWarning.recordedByNameShown
     MandateWarning.reasonByNameShown PrivacyNoticeDelivery.sentByNameShown
     CustomerMessage.sentByNameShown CustomerMessage.toAddress CustomerStatement.preparedByNameShown
     CustomerStatementHandOver.recordedByNameShown CustomerChannelConsent.recordedByNameShown
     CustomerChannelConsent.withdrawnByNameShown
     PolicyContractContent.insurerAddress PaymentChannel.bankName Cheque.bankName Adjuster.name Adjuster.firm Adjuster.licenceNumber`,
  ),
  ...list(
    "the number of a contract or of a payment: it points at the paper, and the figures stay (decision 239)",
    `RFQ.requestNumber Quotation.quotationNumber Policy.policyNumber CoverNote.coverNoteNumber
     Claim.claimNumber Claim.insurerClaimReference Receipt.reference
     CommissionLedgerEntry.paymentReference ClientFundsLedgerEntry.reference
     InsuranceApplication.applicationReference
     ComplaintLevelMove.paperReference OpeningBalance.oldReference Voucher.reference
     Cheque.chequeNumber DirectPremiumPayment.reference ClaimMoneyAboveDecision.reference
     BroughtInPolicy.policyNumber`,
  ),
  ...list(
    "figures of the cover by coverage key",
    `Quotation.limits Quotation.sumsInsured PolicySchedule.limits PolicySchedule.sumsInsured
     PolicyChecking.checklistResult
     Endorsement.targetCoverage Quotation.namedPerils Quotation.extensions
     PolicySchedule.namedPerils PolicySchedule.extensions
     RenewalInsurerNotice.limits RenewalInsurerNotice.sumsInsured
     RenewalInsurerNotice.namedPerils RenewalInsurerNotice.extensions`,
  ),
  ...list(
    "why a month is opened again: its request reverses no entry, so no customer stands behind the row",
    `LedgerPeriodEvent.reason`,
  ),
  ...list(
    "a digest, a key of the file store, or counts the function itself writes",
    `MandateLink.tokenHash CustomerStatementLink.tokenHash Document.storageRef
     DisposalBatchItem.executedSummary`,
  ),
]);

const models = Prisma.dmmf.datamodel.models;
const forgotten = (of: readonly Model[], erased: ReadonlySet<string>) =>
  wordColumns(of).filter(
    (c) => !erased.has(c) && !CARRIES_NOTHING_OF_HIS.has(c),
  );

describe("what is written over when a customer is erased, against the schema", () => {
  const erased = columnsErased();
  const every = new Set(
    models.flatMap((m) => m.fields.map((f) => `${m.name}.${f.name}`)),
  );

  it("reads a real list and real tables", () => {
    expect(erased.size).toBeGreaterThan(150);
    expect(tablesOfHis(models).length).toBeGreaterThan(80);
    expect(erased.has("Customer.legalName")).toBe(true);
  });

  it("every column of his that can hold words is written over, or named with why not", () => {
    expect(forgotten(models, erased)).toEqual([]);
  });

  it("nothing of an insurance company's own is written over by an office's erasure", () => {
    const theirs = (c: string) =>
      THE_COMPANYS_OWN.has(c.split(".")[0]) || c.startsWith("Gate");
    expect([...erased].filter(theirs)).toEqual([]);
    expect(
      models
        .map((m) => m.name)
        .filter((m) => /^Gate[A-Z]/.test(m))
        .sort(),
    ).toEqual([...THE_COMPANYS_OWN].filter((m) => m.startsWith("Gate")).sort());
  });

  it("both lists name columns that exist", () => {
    expect([...erased].filter((c) => !every.has(c))).toEqual([]);
    expect(
      [...CARRIES_NOTHING_OF_HIS.keys()].filter((c) => !every.has(c)),
    ).toEqual([]);
  });

  it("a column is not declared harmless and erased at once", () => {
    expect(
      [...CARRIES_NOTHING_OF_HIS.keys()].filter((c) => erased.has(c)),
    ).toEqual([]);
  });

  it("fires on a planted column, on his table and one step away from it", () => {
    const claim = models.find((m) => m.name === "Claim")!;
    const note = claim.fields.find((f) => f.type === "String" && !f.isId)!;
    const link = claim.fields.find(
      (f) => f.type === "Customer" || (f.relationFromFields?.length ?? 0) > 0,
    )!;
    const planted: Model[] = [
      ...models.filter((m) => m.name !== "Claim"),
      {
        ...claim,
        fields: [...claim.fields, { ...note, name: "witnessName" }],
      },
      {
        name: "ClaimWitness",
        fields: [
          { ...link, type: "Claim", relationFromFields: ["claimId"] },
          { ...note, name: "claimId" },
          { ...note, name: "saidByHim" },
        ],
      },
    ];
    expect(forgotten(planted, erased)).toEqual([
      "Claim.witnessName",
      "ClaimWitness.saidByHim",
    ]);
  });
});
