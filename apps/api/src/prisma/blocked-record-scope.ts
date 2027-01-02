/**
 * MODULE 11 ITEM 4 — «المحجوب يخرج من القوائم والبحث والعمل اليومي».
 *
 * One rule at the point every query passes, and not a filter in each list: a list written next month
 * is covered the day it is written, as `BlockedRecordGuard` covers a route by the ids it carries.
 *
 * It narrows a LIST or its count, on a read, and nothing else. A figure keeps every record it always
 * counted: its route says so with `@ReachesBlockedRecords(why)`, and the guard then leaves this off.
 */

/** From a record to the customer it is about. */
export const PATH_TO_CUSTOMER: Readonly<Record<string, readonly string[]>> = {
  Customer: [],
  // The nine records of art. 17/أ.
  Mandate: ['customer'],
  Interaction: ['customer'],
  CommunicationLog: ['customer'],
  Policy: ['customer'],
  Endorsement: ['policy', 'customer'],
  Invoice: ['customer'],
  Receipt: ['invoice', 'customer'],
  CommissionLedgerEntry: ['policy', 'customer'],
  Refund: ['endorsement', 'policy', 'customer'],
  Complaint: ['customer'],
  // Daily work.
  BrokerArrival: ['customer'],
  Claim: ['customer'],
  ClientDecision: ['opportunity', 'customer'],
  CoBrokerageAgreement: ['customer'],
  ComparisonMatrix: ['rfq', 'opportunity', 'customer'],
  CrossSellOpportunity: ['customer'],
  CustomerChannelConsent: ['customer'],
  CustomerDeparture: ['customer'],
  CustomerFeedback: ['customer'],
  CustomerMessage: ['customer'],
  CustomerPepDeclaration: ['customer'],
  CustomerScreeningNotDoneReason: ['customer'],
  CustomerStatement: ['customer'],
  // CLOSING STAGE 1 — an application of his; a paper of an operation names no customer and stays.
  FilledForm: ['customer'],
  InsuranceProgram: ['riskProfile', 'customer'],
  InsuredPerson: ['customer'],
  KYCRecord: ['customer'],
  MandateWarning: ['customer'],
  NeedsAssessment: ['riskProfile', 'customer'],
  Opportunity: ['customer'],
  PolicyHeldThroughAnotherBroker: ['customer'],
  PrivacyNoticeDelivery: ['customer'],
  Quotation: ['rfq', 'opportunity', 'customer'],
  RFQ: ['opportunity', 'customer'],
  RfqArticle15DExemption: ['rfq', 'opportunity', 'customer'],
  Recommendation: ['opportunity', 'customer'],
  RenewalCase: ['policy', 'customer'],
  RetentionCase: ['customer'],
  RiskProfile: ['customer'],
  RiskRatingReview: ['kycRecord', 'customer'],
  ScreeningOperationWarning: ['customer'],
  ServiceRequest: ['customer'],
  SoleBrokerAppointment: ['customer'],
  UpSellRecommendation: ['customer'],
};

/** Records of a customer that stay in their lists when his file is blocked, each with its reason. */
export const LISTED_WHILE_BLOCKED: Readonly<Record<string, string>> = {
  ClientFundsLedgerEntry: 'money: the books keep every entry',
  CoBrokeragePaper: 'its own deletion is told and shown before it happens',
  ConsentRecord: 'his rights over his data outlive the relationship',
  CustomerDisability: 'read on one file, which the guard keeps',
  CustomerIdentifierCorrection: 'read on one file, which the guard keeps',
  CustomerReturn: 'the record that brings him back',
  CustomerFee: 'money: the books keep every fee and its declaration',
  DataSubjectRequest: 'his rights over his data outlive the relationship',
  DataTransferRecord: 'the register an inspection reads',
  DisposalBatchItem: 'the erasure of a blocked file is its subject',
  DuplicateNameWarning: 'a decision of whoever created the file',
  JournalEntry: 'money: the books keep every entry, without his name',
  LegacyImportIssue: 'a row of an imported file, deleted on its own clock',
  LegalHold: 'a court’s order stands whatever became of the file',
  Cheque: 'money: the books keep every cheque',
  MoneyMovement: 'money: the books keep every movement',
  PaymentChannel: 'money: the books keep every channel',
  RecordHistoryText: 'read through the audit trail',
  ReplacedMedicalReport: 'deleted on its own clock',
  SuspicionReport: 'the officer’s case does not depend on the relationship',
  TransactionMonitoringAlert: 'an open alert is answered, whoever left',
  UltimateBeneficialOwner: 'read on one file, which the guard keeps',
  Voucher: 'money: the books keep every numbered paper',
};

const NARROWED = new Set(['findMany', 'count', 'groupBy']);
const BLOCKED = { blockedOn: { not: null } };

export function hideBlockedRecords(
  model: string,
  operation: string,
  args: unknown,
): unknown {
  if (!NARROWED.has(operation)) return args;
  const given = (args ?? {}) as Record<string, unknown>;
  const where = given.where as Record<string, unknown> | undefined;
  let hidden: Record<string, unknown> | undefined;
  if (model === 'Document') {
    // A document hangs on his file or on a policy of his.
    hidden = {
      AND: [
        { NOT: { customer: BLOCKED } },
        { NOT: { policy: { customer: BLOCKED } } },
      ],
    };
  } else {
    const path = PATH_TO_CUSTOMER[model];
    if (path === undefined) return args;
    hidden = {
      NOT: path.reduceRight<Record<string, unknown>>(
        (inner, step) => ({ [step]: inner }),
        BLOCKED,
      ),
    };
  }
  return { ...given, where: where ? { AND: [where, hidden] } : hidden };
}
