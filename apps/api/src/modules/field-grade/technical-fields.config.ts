/**
 * WHAT HOLDS NOTHING A PERSON READS, and why. Read by the guard beside `system-field-grades.ts`: a record
 * or a field that is neither graded there nor named here fails by name.
 */
export const RECORDS_WITHOUT_A_ROW: Readonly<
  Record<string, readonly string[]>
> = {
  'how a person signs in: codes, sessions and links that no screen shows': [
    'PasswordHistoryEntry',
    'RefreshToken',
    'UserSession',
    'PasswordResetToken',
    'MfaCredential',
    'TrustedDevice',
    'SecurityConfig',
    'CustomerStatementLink',
    'MandateLink',
  ],
  'a counter from which the next number is taken': [
    'VoucherCounter',
    'InvoiceNumberCounter',
    'CommissionCounter',
    'JournalCounter',
    'OfficeCounter',
  ],
  'written by the system about its own work, and graded where the words were first typed':
    [
      'AuditLogEntry',
      'RecordHistoryText',
      'SlaTimer',
      'ErasedRecord',
      'DocumentContent',
      'UnsavedPaper',
      'ScreeningRequest',
      'WatchlistSyncRun',
      'AccessAnomalyAlert',
      'GateDelivery',
      'OfficeDataExportPart',
      'OfficeLegalValueNotice',
      'OfficePermissionDismissal',
    ],
  'the platform’s own words, the same for every office': [
    'Permission',
    'BrokerageKindDescription',
    'RegulatoryActionKindDescription',
    'RegulatoryActionBasisDescription',
    'IntegrationMethodDescription',
  ],
  'kept and no longer written: its work moved to another record': [
    'PremiumTransaction',
    'ClientFundsLedgerEntry',
    'RenewalRecommendation',
    'SecurityAwarenessTraining',
    'DocumentTemplate',
  ],
  'the insurance company’s own book, which no office reads': [
    'CompanyQuotationDraft',
    'CompanyRequestNote',
    'CompanyPolicyDraft',
    'CompanyChangeDraft',
    'CompanyReceipt',
  ],
};

export interface FieldShape {
  name: string;
  type: string;
  isId: boolean;
  isReference: boolean;
}

interface Rule {
  why: string;
  holds: (field: FieldShape) => boolean;
}

const named = (...names: string[]) => {
  const set = new Set(names);
  return (f: FieldShape) => set.has(f.name);
};
const like = (pattern: RegExp) => (f: FieldShape) => pattern.test(f.name);

export const TECHNICAL_FIELD_RULES: readonly Rule[] = [
  {
    why: 'it names another record, by its id',
    holds: (f) => f.isId || f.isReference || /Ids?$/.test(f.name),
  },
  {
    why: 'the moment the system wrote it; a moment a person types is graded in the definitions',
    holds: (f) => f.type === 'DateTime' && f.name.endsWith('At'),
  },
  {
    why: 'a fingerprint or a spelling used to compare, never shown',
    holds: like(
      /(Hash|Sha256|Fingerprint)$|^(sha256|checksum|idempotencyKey|nationalIdKey|passportNumberKey|canonicalKey|variantKey|canonical\w*|normalizedName|subjectCanonical)$/,
    ),
  },
  {
    why: 'a copy of a name or a job title as it was that day, graded where it is typed',
    holds: like(/(NameShown|^nameShown|^jobShown)$/),
  },
  {
    why: 'its place in an order',
    holds: (f) =>
      f.type === 'Int' &&
      /^(displayOrder|position|stageOrder|lineNumber|rowIndex|sequence|sourcePrintedPage|round|oldAuditRowsRemaining)$/.test(
        f.name,
      ),
  },
  {
    why: 'how a file is kept',
    holds: named(
      'storageRef',
      'bytes',
      'byteSize',
      'contentType',
      'sourceDocumentRef',
    ),
  },
  {
    why: 'the name of a value inside the code',
    holds: named(
      'code',
      'agencyCode',
      'policyCode',
      'processType',
      'workflowState',
      'timezone',
      'sourceEntityType',
      'aboutEntityType',
      'entity',
      'constraintName',
      'insuranceLineCode',
      'fieldKey',
      'paperKey',
      'defaultKey',
      'builtInPaper',
      'key',
      'groupKey',
      'meaning',
      'doubt',
      'anchor',
      'grantingRoleNames',
      'multipleGrantingRoles',
      'isSystem',
      'responsibilitySentence',
      'statusBeforeModule10',
    ),
  },
  {
    why: 'how the machine did it',
    holds: named(
      'algorithmVersion',
      'datasetVersion',
      'recordCount',
      'addedCount',
      'networkAddress',
      'apiEndpoint',
      'oauthRefreshTokenEnc',
      'lastError',
      'failedLoginAttempts',
      'mfaEnrollmentPending',
      'authProvider',
    ),
  },
];

export const whyTechnical = (field: FieldShape): string | null =>
  TECHNICAL_FIELD_RULES.find((rule) => rule.holds(field))?.why ?? null;
