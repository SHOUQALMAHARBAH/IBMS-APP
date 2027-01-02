import { Prisma } from '@ibms/db';
import {
  ENCRYPTED_ELSEWHERE,
  ENCRYPTED_FIELDS,
} from '../security/encrypted-fields';

/**
 * MODULE 11 ITEM 13 — WHAT THE OFFICE'S OWN COPY HOLDS, AND WHAT IT NEVER DOES.
 *
 * Every table that belongs to an office is named once below, either in an area that is copied or in a
 * group that is left out with its reason. `office-export.guard.spec.ts` compares the two with the
 * schema, so a new table fails the build until somebody decides which it is.
 *
 * ⛔ What is left out is the same for every office and is told to every office in the same words. A
 * line that appeared only where a suspicion report exists would be the report.
 */
export const COPIED_AREAS = {
  OFFICE: [
    'Organization',
    'Branch',
    'Department',
    'SecurityConfig',
    'OrganizationWorkingWeek',
    'OrganizationCapitalSplit',
    'OfficeRegulatorySetting',
    'OfficeCounter',
    'InvoiceNumberCounter',
    'OfficeInsuranceLine',
    'OfficeLegalValueNotice',
    'LegalValue',
    'SlaPolicy',
    'SlaPolicyEscalation',
    'SlaHoliday',
    'SlaTimer',
    'BcpDrPlan',
    'KnowledgeBaseArticle',
    'DocumentTemplate',
    'InformationAsset',
  ],
  STAFF: [
    'User',
    'Employee',
    'JobTitle',
    'EmployeeQualification',
    'EmployeeExperience',
    'EmployeeExamRecord',
    'EmployeeYearlyDeclaration',
    'EmployeeCbjApprovalBranch',
    'EmployeePerformanceRecord',
    'EmployeeHandOver',
    'OwnerTransfer',
    'TrainingCourse',
    'SecurityAwarenessTraining',
    'OfficeVacancy',
    'OfficeVacancyLine',
    'Role',
    'RoleScopeBranch',
    'RolePermission',
    'UserRoleAssignment',
    'OfficePermissionDismissal',
    'AccessRecertificationCycle',
    'AccessRecertificationItem',
    'AccessDeprovisioningChecklist',
    'SalesTarget',
    'AccessRequest',
    'TemporaryPermission',
  ],
  LICENCES: [
    'BrokerLicense',
    'BrokerLicenseScopeLine',
    'LicenseRenewalDeclaration',
    'ProfessionalIndemnityPolicy',
    'ProfessionalIndemnityRiskEvent',
    'RegulatoryAction',
    'RegulatoryActionScopeBranch',
    'RegulatoryActionScopeLine',
    'RegulatorSubmission',
    'RegulatorCorrespondence',
    'InsurerConcentrationReason',
    'InsurerViolationReport',
    'LicenseWindDownArrangement',
  ],
  CUSTOMERS: [
    'Customer',
    'CustomerOnboardingDraft',
    'CustomerIdentifierCorrection',
    'UltimateBeneficialOwner',
    'InsuredPerson',
    'CustomerDisability',
    'CustomerPepDeclaration',
    'CustomerReturn',
    'CustomerFeedback',
    'DuplicateNameWarning',
    'Interaction',
    'CommunicationLog',
    'RetentionCase',
    'LegacyImportBatch',
    'LegacyImportIssue',
  ],
  LEADS: ['Lead', 'LeadStageTransition', 'Prospect'],
  KYC: [
    'KYCRecord',
    'ScreeningResult',
    'ScreeningRequest',
    'ScreeningMatch',
    'ScreeningCaseNote',
    'ScreeningHoldRelease',
    'ScreeningOperationWarning',
    'CustomerScreeningNotDoneReason',
    'RiskRating',
    'RiskRatingReview',
    'AmlOfficerDesignation',
    'AmlRiskAssessment',
  ],
  NEEDS: [
    'RiskProfile',
    'Asset',
    'NeedsAssessment',
    'InsuranceProgram',
    'InsuranceProgramLine',
    'CrossSellOpportunity',
    'UpSellRecommendation',
  ],
  INSURERS: [
    'Insurer',
    'InsurerOfferedLine',
    'InsurerProduct',
    'InsurerProductReference',
    'InsurerAgreement',
    'InsurerPerformanceScore',
    'OfficeInsurerFormTemplate',
    'OfficeInsurerFormField',
    'CommissionAgreement',
  ],
  QUOTES: [
    'Opportunity',
    'RFQ',
    'RFQInsurer',
    'RfqArticle15DExemption',
    'Quotation',
    'QuotationValidityConfirmation',
    'QuotationLetter',
    'ComparisonMatrix',
    'ComparisonMatrixRow',
    'Recommendation',
    'ConflictOfInterestDisclosure',
    'ConflictOfInterestRegisterEntry',
    'ClientDecision',
    'InsuranceApplication',
    'InsuranceApplicationResponse',
    'InsuranceApplicationCorrection',
    // CLOSING STAGE 1 — the office's own forms, and every one filled.
    'OfficeForm',
    'OfficeFormVersion',
    'OfficeFormItem',
    'OfficeFormUse',
    'FilledForm',
    'FilledFormAnswer',
  ],
  POLICIES: [
    'Policy',
    'PolicySchedule',
    'PolicyContractContent',
    'PolicyParty',
    'PolicyIssuanceDeclaration',
    'PolicyChecking',
    'CoverNote',
    'DeliveryRecord',
    'Endorsement',
    'Cancellation',
    'RenewalCase',
    'RenewalRecommendation',
    // MODULE 18 — the office's window per line, the insurer's notices and what the customer was told.
    'RenewalWindowLine',
    'RenewalStatement',
    'RenewalInsurerNotice',
    'PolicyEndNotice',
    'CustomerMessage',
    'CustomerStatement',
    'CustomerStatementHandOver',
    'CustomerChannelConsent',
    'LossRatio',
    'Article15DPremiumAlert',
  ],
  CLAIMS: [
    'Claim',
    'ClaimCompanyDecision',
    'ClaimCustomerNotice',
    'ClaimResponsibleChange',
    'ClaimReopening',
    'ClaimPapersEvent',
    'ClaimRequiredPaper',
    'ClaimDocument',
    'ClaimStatusHistory',
    'ClaimFollowUpAlert',
    'Settlement',
    'ThirdPartyClaimant',
    'Adjuster',
  ],
  MONEY: [
    'PremiumTransaction',
    'Invoice',
    'InvoiceInstalment',
    'OpeningBalance',
    'Receipt',
    'Remittance',
    'Refund',
    'PaymentChannel',
    'CommissionLedgerEntry',
    'CommissionReversal',
    'CommissionMovement',
    'CommissionCounter',
    'CommissionSettlement',
    'CommissionSettlementLine',
    'CommissionReceipt',
    'CommissionTaxDocument',
    'CustomerFee',
    'PartnerBroker',
    'CommissionSplit',
    'PartnerShareMovement',
    'NeedsQuestionnaireVersion',
    'PartnerPayment',
    'ReconciliationException',
    'ClientFundsLedgerEntry',
    'MoneyMovement',
    // Module 8 — the numbered papers and their counters, the trust account with its statements,
    // cheques, and every record of money that is not the office's.
    'Voucher',
    'VoucherCounter',
    'TrustAccount',
    'TrustAccountStatement',
    'TrustStatementLine',
    'TrustStatementMatch',
    'MoneyDifference',
    'Cheque',
    'ChequeEvent',
    'PaymentMeansSwitchedOff',
    'DirectPremiumPayment',
    'UnpaidPremiumCarriedByOffice',
    'InsurerNonPaymentNotice',
    'PremiumCollectionBarredKind',
    'PremiumCollectionBarredLine',
    'ClaimMoney',
    'UncollectedDebtClosure',
    'VoucherCancellation',
    'CarriedPremiumPayment',
    'LedgerAccount',
    'PostingRule',
    'LedgerYear',
    'LedgerPeriodEvent',
    'JournalCounter',
    'JournalRequest',
    'JournalRequestLine',
    'JournalEntry',
    'JournalLine',
    'RequiredCapital',
  ],
  COMPLAINTS: [
    'Complaint',
    'ComplaintAction',
    'ComplaintLevelMove',
    'EscalationRecord',
    'ServiceRequest',
    'ServiceRequestResponsibleChange',
  ],
  MANDATES: [
    'MandateTextVersion',
    'Mandate',
    'MandateLine',
    'MandateEvent',
    'MandateWarning',
    'BrokerArrival',
    'PolicyHeldThroughAnotherBroker',
    'CustomerDeparture',
    'SoleBrokerAppointment',
    'BrokerRelationLine',
    'CoBrokerageAgreement',
    'CoBrokeragePaper',
  ],
  PRIVACY: [
    'ConsentTextVersion',
    'ConsentRecord',
    'DataSubjectRequest',
    'DataSubjectRequestOutcome',
    'PrivacyNotice',
    'PrivacyNoticeDelivery',
    'RopaEntry',
    'OfficeStandard',
    'OfficeStandardAcknowledgement',
    'PrivacyStatusReport',
    'DpiaScreening',
    'DpiaAssessment',
    'DpiaRisk',
    'DpiaMeasure',
    'DpiaSignature',
    'DataProtectionOfficer',
    'DataProtectionOfficerCondition',
    'DataSharingApproval',
    'DataTransferRecord',
    'CrossBorderTransferRecord',
    'Vendor',
    'DataProcessingAgreement',
    'VendorReview',
    'VendorSubProcessor',
    'PrivacyRound',
    'PrivacySample',
    'PrivacySampleItem',
  ],
  RETENTION: [
    'RetentionScheduleItem',
    'RetentionExtension',
    'RetentionArchiveRetrieval',
    'LegalHold',
    'DisposalBatch',
    'DisposalBatchItem',
    'CertificateOfDestruction',
    'RecordDeletionNotice',
    'UnsavedPaper',
    'ReplacedMedicalReport',
    'ErasedRecord',
    'BackupDeletionRequest',
  ],
  COMPLIANCE: [
    'ComplianceCalendarItem',
    'RiskRegisterItem',
    'InternalAuditFinding',
    'IncidentReport',
    'IncidentContainmentAction',
    'IncidentNotice',
    'CombinedDutyAct',
    'DeclaredAct',
  ],
  HISTORY: ['AuditLogEntry', 'RecordHistoryText', 'Document'],
} as const satisfies Record<string, readonly string[]>;

export type CopiedArea = keyof typeof COPIED_AREAS;

/** The area as the copy's own first sheet names it; the screen has the same words in its dictionary. */
export const AREA_NAME_AR: Record<CopiedArea, string> = {
  OFFICE: 'المكتب وفروعه وإعداداته',
  STAFF: 'الموظفون وصلاحياتهم',
  LICENCES: 'التراخيص والبنك المركزي',
  CUSTOMERS: 'العملاء',
  LEADS: 'العملاء المحتملون',
  KYC: 'اعرف عميلك وفحص القوائم',
  NEEDS: 'الاحتياجات والبرامج',
  INSURERS: 'شركات التأمين',
  QUOTES: 'طلبات الأسعار والعروض',
  POLICIES: 'الوثائق والتجديدات',
  CLAIMS: 'المطالبات',
  MONEY: 'المال والعمولات',
  COMPLAINTS: 'الشكاوى والطلبات',
  MANDATES: 'التفويضات والوسطاء الآخرون',
  PRIVACY: 'حماية البيانات',
  RETENTION: 'مدد الحفظ والمحو',
  COMPLIANCE: 'الالتزام والمخاطر',
  HISTORY: 'سجلّ الأعمال والملفات',
};

export type CopiedTable =
  (typeof COPIED_AREAS)[keyof typeof COPIED_AREAS][number];
export const COPIED_TABLES: readonly CopiedTable[] =
  Object.values(COPIED_AREAS).flat();

/** What no copy holds, for any office, and the sentence every copy and the screen say about it. */
export const LEFT_OUT = [
  {
    kind: 'SIGN_IN',
    tables: [
      'PasswordHistoryEntry',
      'MfaCredential',
      'RefreshToken',
      'UserSession',
      'PasswordResetToken',
      'TrustedDevice',
      'MandateLink',
      'CustomerStatementLink',
      'OrganizationEmailIntegration',
      'AccessAnomalyAlert',
    ],
    why: 'كلمات المرور ورموز الدخول وأجهزة الدخول وروابط العملاء: مفاتيح للدخول وليست بيانات عمل.',
  },
  {
    kind: 'SUSPICION',
    tables: [
      'SuspicionReport',
      'SuspicionReportEvent',
      'TransactionMonitoringAlert',
    ],
    why: 'سجلّ الاشتباه وتنبيهات مراقبة العمليات: تبقى في صفحاتها لمن يحق له فتحها، ولا تدخل نسخة أي مكتب، سواء كان فيها شيء أم كانت فارغة. ومعها ما بُحث عنه في سجلّ الأعمال.',
  },
  {
    kind: 'COMPANY_SIDE',
    tables: [
      'CompanyQuotationDraft',
      'CompanyRequestNote',
      'CompanyPolicyDraft',
      'CompanyReceipt',
      'CompanyChangeDraft',
    ],
    why: 'مسودّات شركات التأمين وملاحظاتها وما سجّلت أنه وصلها على بوابتها: بيانات تلك الشركات.',
  },
  {
    kind: 'COPIES',
    tables: ['OfficeDataExport', 'OfficeDataExportPart', 'DocumentContent'],
    why: 'النسخ السابقة نفسها. أمّا الملفات فتخرج ملفات في أجزائها.',
  },
] as const;

/**
 * A row ABOUT something the copy never holds would tell that it exists: its line in the audit trail,
 * its deadline. So such rows stay out of the tables that are copied too.
 */
export const NEVER_NAMED: readonly string[] = LEFT_OUT.filter(
  (group) => group.kind === 'SUSPICION',
).flatMap((group) => group.tables);

/** Columns that no copy holds, whatever the table: a proof of who somebody is, or a fingerprint. */
const NEVER: Readonly<Record<string, readonly string[]>> = {
  User: ['passwordHash'],
  Customer: ['nationalIdKey', 'passportNumberKey'],
  UltimateBeneficialOwner: ['passportNumberKey'],
  InsuredPerson: ['passportNumberKey'],
  ScreeningRequest: ['idempotencyKey', 'subjectFingerprint'],
  DuplicateNameWarning: ['canonicalKey'],
  // Where our own store keeps the bytes; it opens nothing anywhere else.
  Document: ['storageRef'],
  // Counts by table of what an erasure touched: older rows may count a report the copy never names.
  DisposalBatchItem: ['executedSummary'],
};

/** Columns whose name looks like a key and is not one. The guard asks for each by name. */
export const NOT_A_KEY: Readonly<Record<string, readonly string[]>> = {
  User: ['passwordUpdatedAt', 'mustChangePassword'],
  SecurityConfig: ['accessTokenTtlMinutes', 'refreshTokenTtlDays'],
  Role: ['requiresHardwareToken'],
  CommissionAgreement: ['variantKey'],
  OfficeInsurerFormField: ['fieldKey'],
  OfficeStandard: ['paperKey'],
  OfficeForm: ['defaultKey'],
  OfficeFormItem: ['key', 'groupKey'],
};

export interface CopiedColumn {
  name: string;
  type: string;
  isList: boolean;
  /** Sealed in the database and written open into the copy, which is itself sealed. */
  sealed: boolean;
}

export const MODELS = new Map(
  Prisma.dmmf.datamodel.models.map((m) => [m.name, m]),
);

/** A column of `table` that is sealed at rest: under the pii key, or by the history's own vault. */
function isSealed(table: string, column: string): boolean {
  const lists: Readonly<Record<string, readonly string[]>> = {
    ...ENCRYPTED_FIELDS,
    ...ENCRYPTED_ELSEWHERE,
  };
  return lists[table]?.includes(column) ?? false;
}

export function columnsOf(table: string): CopiedColumn[] {
  const model = MODELS.get(table);
  if (!model) throw new Error(`${table} is not a table of the schema.`);
  return model.fields
    .filter((f) => f.kind !== 'object' && !NEVER[table]?.includes(f.name))
    .map((f) => ({
      name: f.name,
      type: f.type,
      isList: f.isList,
      sealed: isSealed(table, f.name),
    }));
}

export const isNeverCopied = (table: string, column: string): boolean =>
  NEVER[table]?.includes(column) ?? false;

/**
 * Files that are LISTED and not handed over. A medical report is opened by who may read it and is
 * deleted on its own clock; the Unit's form is part of the register left out above; and an earlier
 * copy of the office is not part of this one.
 */
export const FILES_NEVER_LISTED = [
  'SUSPICION_UNIT_FORM',
  'OFFICE_DATA_EXPORT',
] as const;
export const FILES_ONLY_LISTED = [
  'CUSTOMER_MEDICAL_REPORT',
  'CLAIM_MEDICAL_PAPER',
] as const;
/** And these when they are of the top grade: an application may carry a medical report or speak of his health. */
export const FILES_ONLY_LISTED_AT_THE_TOP_GRADE = [
  'FORM_ATTACHMENT',
  'SIGNED_FORM',
] as const;

/** Above this the files stay in the program, and the copy says so instead of being half of them. */
export const FILES_CEILING_BYTES = 200 * 1024 * 1024;

export const EXPORT_REASON_MIN_LENGTH = 10;
export const EXPORT_DAYS_MIN = 1;
export const EXPORT_DAYS_MAX = 365;

/** A copy that says nothing for this long has stopped: the program was restarted under it. */
export const EXPORT_STALLED_AFTER_MS = 60 * 60_000;

export type OfficeExportState = 'RUNNING' | 'FINISHED' | 'FAILED';

export function exportState(
  row: { requestedAt: Date; finishedAt: Date | null; failedAt: Date | null },
  now: Date,
): OfficeExportState {
  if (row.finishedAt !== null) return 'FINISHED';
  if (row.failedAt !== null) return 'FAILED';
  return now.getTime() - row.requestedAt.getTime() > EXPORT_STALLED_AFTER_MS
    ? 'FAILED'
    : 'RUNNING';
}

/** What a finished copy says about itself: areas with their counts, and the files. */
export interface ExportContents {
  areas: { area: CopiedArea; records: number }[];
  files: { listed: number; handedOver: number };
}
