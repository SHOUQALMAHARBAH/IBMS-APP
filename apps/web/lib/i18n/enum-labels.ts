// The label map for every enum vocabulary the UI prints.
//
// `t(ENUM_LABEL.DsrStatus[row.status])` — one lookup, one place to change a
// wording, and a `Record<...>` that fails to compile the day a value is added
// to the vocabulary without a label to go with it. That last part is the
// point: a missing label used to mean raw `PENDING_KYC` on screen, silently.
import type { TranslationKey } from './translations';
import type { CustomerPaperKind } from '../customer/customer-api';
import type { ConsentPurpose } from '../pdpl/consent-api';
import type {
  PrivacyNoticePart,
  PrivacyNoticeTouchpoint,
} from '../pdpl/privacy-notice-api';
import type {
  SlaDurationUnit,
  SlaSourceType,
} from '../sla/sla-policy-api';

type Labels<T extends string> = Record<T, TranslationKey>;

export const ENUM_LABEL = {
  /** Module 0-ب item (c) — the brokerage licence type. NOT the life/general split, which module 0
   *  derives from the licence's branches and never stores; merging the two axes would destroy that
   *  derivation. */
  /**
   * Contents §ج row ٢٠ — the customer's language preference, which the customer file printed as
   * the stored token `AR`.
   *
   * ⛔ NOT ONE NEW WORD. Both are ENDONYMS already shipping for exactly this thing: «العربية» is
   * `switchToArabic` and «English» is `switchToEnglish`, the two labels on the language switch in
   * the header. A language named in its own script is the same string in both halves of the
   * dictionary — which is why those two keys carry identical text in the AR and EN halves, and
   * why reusing them here needs no second word.
   */
  LanguagePreference: {
    AR: 'switchToArabic',
    EN: 'switchToEnglish',
  } satisfies Labels<'AR' | 'EN'>,
  BrokerageKind: {
    DIRECT: 'brokerageKindDirect',
    REINSURANCE: 'brokerageKindReinsurance',
  } satisfies Labels<'DIRECT' | 'REINSURANCE'>,
  /** Module 0-ب item (b) — the brokerage office's own legal form (art. 3/a: a natural
   *  person may be licensed for ONE insurance type, a company for both). */
  BrokerKind: {
    CORPORATE: 'brokerKindCorporate',
    NATURAL_PERSON: 'brokerKindNaturalPerson',
  } satisfies Labels<'CORPORATE' | 'NATURAL_PERSON'>,
  /** An individual or a company. BOTH KEYS ALREADY EXISTED — the onboarding wizard has
   *  rendered them since it was built, through a map local to that one component, so
   *  `/crm` printing the raw member was pure oversight and cost no Arabic at all. */
  CustomerType: {
    INDIVIDUAL: 'customerTypeIndividual',
    CORPORATE: 'customerTypeCorporate',
  } satisfies Labels<'INDIVIDUAL' | 'CORPORATE'>,
  /** Module 0-ب item (c) — how the system exchanges data with an insurance company. */
  IntegrationMethod: {
    API: 'integrationMethodApi',
    PORTAL: 'integrationMethodPortal',
    EMAIL: 'integrationMethodEmail',
    MANUAL: 'integrationMethodManual',
  } satisfies Labels<'API' | 'PORTAL' | 'EMAIL' | 'MANUAL'>,
  /** Module 0 item (e) — the two insurance TYPES a broker licence covers (art. 3/a). Added here
   *  rather than labelled per screen: the licence scope, the insurance-lines admin screen and the
   *  insurer directory all render this enum. */
  InsuranceLineCategory: {
    GENERAL: 'insuranceLineCategoryGeneral',
    LIFE: 'insuranceLineCategoryLife',
  } satisfies Labels<'GENERAL' | 'LIFE'>,
  /** Module 0 item (g) — a person's CBJ approval standing. */
  CbjApprovalStatus: {
    CURRENT: 'cbjApprovalStatusCurrent',
    SUSPENDED: 'cbjApprovalStatusSuspended',
    CANCELLED: 'cbjApprovalStatusCancelled',
  } satisfies Labels<'CURRENT' | 'SUSPENDED' | 'CANCELLED'>,
  AuditAction: {
    CREATE: 'auditActionCreate',
    READ: 'auditActionRead',
    UPDATE: 'auditActionUpdate',
    DELETE: 'auditActionDelete',
    // Three actions the database has stored all along with no label here. The compiler found them the
    // moment the web's `AuditAction` union was corrected — this map is a total `satisfies`, which is
    // IMPROVEMENTS § 1.45's form-that-cannot-express-the-mistake doing its job.
    DISCARD: 'auditActionDiscard',
    SLA_ESCALATED: 'auditActionSlaEscalated',
    ENCRYPTION_KEY_USED: 'auditActionEncryptionKeyUsed',
    APPROVE: 'auditActionApprove',
    REJECT: 'auditActionReject',
    TRANSITION: 'auditActionTransition',
    EXPORT: 'auditActionExport',
    PRINT: 'auditActionPrint',
    LOGIN: 'auditActionLogin',
    LOGIN_FAILED: 'auditActionLoginFailed',
    LOGOUT: 'auditActionLogout',
    PASSWORD_RESET_REQUESTED: 'auditActionPasswordResetRequested',
    PASSWORD_RESET_COMPLETED: 'auditActionPasswordResetCompleted',
    MFA_ENROLLED: 'auditActionMfaEnrolled',
    MFA_VERIFIED: 'auditActionMfaVerified',
    MFA_FAILED: 'auditActionMfaFailed',
    STEP_UP_VERIFIED: 'auditActionStepUpVerified',
    ACCESS_WINDOW_EXPIRED: 'auditActionAccessWindowExpired',
    /*
     * OWNER DECISION 168 — and the COMPILER is what demanded these two, which is decision 148's
     * rule working: a partial map over a closed union renders a BLANK CELL, so the union being
     * total is a type error rather than an empty column in the audit trail.
     */
    DEACTIVATE: 'auditActionDeactivate',
    REACTIVATE: 'auditActionReactivate',
    /* Owner decisions 185/187 — the responsible employee changed. */
    TRANSFER: 'auditActionTransfer',
  } satisfies Labels<string>,
  // `BrokerLicenseStatus` IS GONE from here, with its column. It mapped `active | lapsed` — the
  // two-value marker that was the third of three answers to "is this office licensed". The office
  // standing is derived in six states now (`deriveLicenseStanding`), and the regulatory-compliance
  // screen labels them through its own `STANDING_LABEL`, which is a TOTAL map over the union rather
  // than a loose index, so a seventh state is a compile error instead of a raw word on screen.
  ClaimStatus: {
    APPROVED: 'claimStatusApproved',
    NOTIFIED: 'claimStatusNotified',
    REGISTERED: 'claimStatusRegistered',
    DOCUMENTATION_IN_PROGRESS: 'claimStatusDocumentationInProgress',
    UNDER_ASSESSMENT: 'claimStatusUnderAssessment',
    PARTIALLY_APPROVED: 'claimStatusPartiallyApproved',
    DECLINED: 'claimStatusDeclined',
    SETTLED: 'claimStatusSettled',
    CLOSED: 'claimStatusClosed',
    /* MODULE 10 — the light states. «مُبلَّغ عنها» is the shipped word for a reported claim, so
       REPORTED reads it rather than a second one; the eight above stay for the status history. */
    REPORTED: 'claimStatusNotified',
    SENT_TO_COMPANY: 'm10StateSent',
    COMPANY_ASKED_FOR_PAPERS: 'm10StateAskedPapers',
    COMPANY_DECIDED: 'm10StateDecided',
    CUSTOMER_TOLD: 'm10StateTold',
  } satisfies Labels<string>,
  ComplaintStatus: {
    LOGGED: 'complaintsStatusLogged',
    ASSIGNED: 'complaintsStatusAssigned',
    IN_PROGRESS: 'complaintsStatusInProgress',
    ESCALATED: 'complaintsStatusEscalated',
    RESOLVED: 'complaintsStatusResolved',
    CLOSED: 'complaintsStatusClosed',
  } satisfies Labels<string>,
  CrossSellStatus: {
    OPEN: 'xsStatusOpen',
    CONVERTED: 'xsStatusConverted',
    DISMISSED: 'xsStatusDismissed',
  } satisfies Labels<string>,
  CustomerStatus: {
    PENDING_KYC: 'customerStatusPendingKyc',
    ACTIVE: 'customerStatusActive',
    SUSPENDED: 'customerStatusSuspended',
    CLOSED: 'customerStatusClosed',
  } satisfies Labels<string>,
  DataClassification: {
    PUBLIC: 'dataClassPublic',
    INTERNAL: 'dataClassInternal',
    CONFIDENTIAL: 'dataClassConfidential',
    HIGHLY_CONFIDENTIAL: 'dataClassHighlyConfidential',
  } satisfies Labels<string>,
  DataSharingChannel: {
    SECURE_SFTP: 'dshChannelSecureSftp',
    ENCRYPTED_EMAIL: 'dshChannelEncryptedEmail',
    VENDOR_SECURE_PORTAL: 'dshChannelVendorSecurePortal',
    CBJ_REGULATORY_PORTAL: 'dshChannelCbjRegulatoryPortal',
    IN_PERSON_ENCRYPTED_MEDIA: 'dshChannelInPersonEncryptedMedia',
    UNENCRYPTED_EMAIL: 'dshChannelUnencryptedEmail',
    POSTAL_MAIL: 'dshChannelPostalMail',
    OTHER_UNSECURED: 'dshChannelOtherUnsecured',
  } satisfies Labels<string>,
  DatasetVersionStatus: {
    DOWNLOADED: 'datasetStatusDownloaded',
    VALIDATED: 'datasetStatusValidated',
    PUBLISHED: 'datasetStatusPublished',
    SUPERSEDED: 'datasetStatusSuperseded',
    REJECTED: 'datasetStatusRejected',
  } satisfies Labels<string>,
  DeliveryMethod: {
    email: 'policyDeliveryMethodEmail',
    portal: 'policyDeliveryMethodPortal',
    courier: 'policyDeliveryMethodCourier',
    in_person: 'policyDeliveryMethodInPerson',
  } satisfies Labels<string>,
  DisposalBatchStatus: {
    NOMINATED: 'rdStatusNominated',
    MANAGER_APPROVED: 'rdStatusManagerApproved',
    DPO_APPROVED: 'rdStatusDpoApproved',
    EXECUTED: 'rdStatusExecuted',
    CLOSED: 'rdStatusClosed',
  } satisfies Labels<string>,
  /**
   * 🔴 TOTAL OVER THE SCHEMA SINCE 2026-11-16, AND IT WAS NOT BEFORE.
   *
   * `satisfies Labels<string>` keys on `string`, so it enforces NOTHING about coverage — the
   * identical hole message 38 found and closed for `InteractionChannel`. This map carried 13
   * keys for 16 members, and a member with no key renders a BLANK CELL rather than failing.
   *
   * `declared-vocabulary.test.ts` now parses the members out of `schema.prisma` and compares
   * them to these keys, so a 17th member fails BY NAME on the commit that adds it.
   */
  DocumentCategory: {
    CERTIFICATE_OF_INSURANCE: 'docCategoryCertificateOfInsurance',
    /* MODULE 5, LAST PART (decision 215) — the two files an office uploads on the insurer file.
       Neither carries a policy, so no document list shows them today; the map is TOTAL, so each
       has its word for the day one does. */
    INSURER_FORM_SOURCE: 'docCategoryInsurerFormSource',
    INSURER_AGREEMENT_SIGNED_COPY: 'docCategoryInsurerAgreementSignedCopy',
    COVER_NOTE: 'docCategoryCoverNote',
    /* MODULE 10 item 11 — a claim's uploaded papers, read through the claim's own routes. */
    CLAIM_PAPER: 'docCategoryClaimPaper',
    CLAIM_MEDICAL_PAPER: 'docCategoryClaimMedicalPaper',
    /* MODULE 13 — the papers of a customer's relationship with a broker, of a co-brokerage
       agreement, and the consent to hand a contract over after the licence stops. Each is read
       through its own routes and is closed on the generic document register. */
    BROKER_RELATIONSHIP_PAPER: 'docCategoryBrokerRelationshipPaper',
    CO_BROKERAGE_PAPER: 'docCategoryCoBrokeragePaper',
    COMPANY_PORTAL_PAPER: 'm19OiPaperFromPortal',
    LICENSE_WIND_DOWN_CONSENT: 'docCategoryLicenseWindDownConsent',
    CUSTOMER_MEDICAL_REPORT: 'docCategoryCustomerMedicalReport',
    /* MODULE 15 part 3 — the notification officer's non-objection paper, the yearly risk
       assessment report, and the filled copy of the Unit's form. Each is read through its own
       routes and is closed on the generic document register; the map is TOTAL, so each has its
       word. */
    AML_OFFICER_NON_OBJECTION: 'docCategoryAmlOfficerNonObjection',
    AML_RISK_ASSESSMENT: 'docCategoryAmlRiskAssessment',
    SUSPICION_UNIT_FORM: 'docCategorySuspicionUnitForm',
    SIGNED_MANDATE: 'docCategorySignedMandate',
    /* A paper uploaded and not yet named by an act. No list shows one; the map is TOTAL. */
    UNFILED_PAPER: 'docCategoryUnfiledPaper',
    CUSTOMER_PAPER: 'docCategoryCustomerPaper',
    /* MODULE 12 — three kinds of paper, each read through its own record's routes. */
    TRAINING_CERTIFICATE: 'docCategoryTrainingCertificate',
    REGULATORY_RECORD_PAPER: 'docCategoryRegulatoryRecordPaper',
    REGULATOR_CORRESPONDENCE: 'docCategoryRegulatorCorrespondence',
    /* MODULE 16 — certificates and evidence on an employee's file, opened through its own routes. */
    EMPLOYEE_FILE_PAPER: 'docCategoryEmployeeFilePaper',
    OFFICE_DATA_EXPORT: 'drDocOfficeCopy',
    /* MODULE 8 — each opened through its own record alone. */
    TRUST_ACCOUNT_STATEMENT: 'm8DocStatement',
    MONEY_PAPER: 'm8DocMoneyPaper',
    BROKER_LICENSE_CERTIFICATE: 'docCategoryBrokerLicenseCertificate',
    INSURER_LICENSE_CERTIFICATE: 'docCategoryInsurerLicenseCertificate',
    REGULATORY_DECISION: 'docCategoryRegulatoryDecision',
    FORM_ATTACHMENT: 'c1aCategoryAttachment',
    SIGNED_FORM: 'c1aCategorySigned',
    OFFICE_FORM_SOURCE: 'c1CategoryFormSource',
    PRIVACY_PAPER: 'c1CategoryPrivacyPaper',
    APPLICATION_PROPOSAL: 'docCategoryApplicationProposal',
    RISK_SURVEY: 'docCategoryRiskSurvey',
    QUOTATION: 'docCategoryQuotation',
    COMPARISON: 'docCategoryComparison',
    RECOMMENDATION: 'docCategoryRecommendation',
    CLIENT_APPROVAL: 'docCategoryClientApproval',
    POLICY: 'docCategoryPolicy',
    ENDORSEMENT: 'docCategoryEndorsement',
    INVOICE: 'docCategoryInvoice',
    RECEIPT: 'docCategoryReceipt',
    CLAIM: 'docCategoryClaim',
    CORRESPONDENCE: 'docCategoryCorrespondence',
    OTHER: 'docCategoryOther',
  } satisfies Labels<string>,
  DocumentClassification: {
    CONFIDENTIAL: 'docClassConfidential',
    HIGHLY_CONFIDENTIAL: 'docClassHighlyConfidential',
  } satisfies Labels<string>,
  /** Module 8 — what a paper of the customer's file is (owner decision 241/6). */
  CustomerPaperKind: {
    IDENTITY_CARD: 'customerPaperKindIdentityCard',
    PASSPORT: 'customerPaperKindPassport',
    COMMERCIAL_REGISTER: 'customerPaperKindCommercialRegister',
    OTHER: 'customerPaperKindOther',
  } satisfies Labels<CustomerPaperKind>,
  DpiaOutcome: {
    AUTO_APPROVED: 'dpiaOutcomeAutoApproved',
    DPO_REVIEW_REQUIRED: 'dpiaOutcomeDpoReviewRequired',
    ESCALATED_FULL_DPIA: 'dpiaOutcomeEscalatedFullDpia',
  } satisfies Labels<string>,
  DsrStatus: {
    RECEIVED: 'dsrStatusReceived',
    IDENTITY_VERIFIED: 'dsrStatusIdentityVerified',
    IN_PROGRESS: 'dsrStatusInProgress',
    PARTIALLY_FULFILLED: 'dsrStatusPartiallyFulfilled',
    FULFILLED: 'dsrStatusFulfilled',
    REJECTED: 'dsrStatusRejected',
    CLOSED: 'dsrStatusClosed',
  } satisfies Labels<string>,
  /**
   * How a request reached the office. The four Arabic labels are the OWNER'S OWN WORDS.
   *
   * `satisfies Labels<string>` matches `DsrType` directly above rather than the tighter
   * `Labels<Union>` form: these maps are keyed by a value arriving over HTTP, and the api's
   * `DSR_INTAKE_CHANNELS` is derived from the generated enum, so a fifth channel reaches the
   * DTO and the screen's `<select>` on the commit that adds it. What catches a missing LABEL is
   * `dsr-intake-channel.test.ts`, which compares this map against the schema's own enum.
   */
  DsrIntakeChannel: {
    POST: 'dsrChannelPost',
    EMAIL: 'dsrChannelEmail',
    TELEPHONE: 'dsrChannelTelephone',
    IN_PERSON: 'dsrChannelInPerson',
    WEBSITE_FORM: 'dsrChannelWebsiteForm',
  } satisfies Labels<string>,
  DsrRequesterCapacity: {
    SELF: 'c1pDsrSelf',
    GUARDIAN: 'c1pDsrGuardian',
    AGENT: 'c1pDsrAgent',
    HEIR: 'c1pDsrHeir',
  } satisfies Labels<string>,
  DsrOtherSubjectKind: {
    BENEFICIARY: 'c1pDsrKindBeneficiary',
    EMPLOYEE: 'c1pDsrKindEmployee',
    FORMER_EMPLOYEE: 'c1pDsrKindFormer',
    OTHER: 'c1pDsrKindOther',
  } satisfies Labels<string>,
  DsrType: {
    ACCESS: 'dsrTypeAccess',
    CORRECTION: 'dsrTypeCorrection',
    DELETION: 'dsrTypeDeletion',
    OBJECTION: 'dsrTypeObjection',
    RESTRICTION: 'drTypeRestriction',
    CONSENT_WITHDRAWAL: 'drTypeWithdrawal',
  } satisfies Labels<string>,
  EndorsementStatus: {
    REQUESTED: 'endStatusRequested',
    SUBMITTED_TO_INSURER: 'endStatusSubmittedToInsurer',
    INSURER_CONFIRMED: 'endStatusInsurerConfirmed',
    FINANCIAL_ADJUSTMENT_CALCULATED: 'endStatusFinancialAdjustmentCalculated',
    REFUND_APPROVAL_PENDING: 'endStatusRefundApprovalPending',
    APPLIED: 'endStatusApplied',
    CLIENT_NOTIFIED: 'endStatusClientNotified',
  } satisfies Labels<string>,
  IncidentClassification: {
    NOT_YET_CLASSIFIED: 'incClassNotYetClassified',
    MATERIAL: 'incClassMaterial',
    NON_MATERIAL: 'incClassNonMaterial',
  } satisfies Labels<string>,
  IncidentSeverity: {
    low: 'incSeverityLow',
    medium: 'incSeverityMedium',
    high: 'incSeverityHigh',
    critical: 'incSeverityCritical',
  } satisfies Labels<string>,
  IncidentStatus: {
    REPORTED: 'incStatusReported',
    CONTAINED: 'incStatusContained',
    IMPACT_ASSESSED: 'incStatusImpactAssessed',
    CLASSIFIED: 'incStatusClassified',
    NOTIFIED: 'incStatusNotified',
    RECOVERED: 'incStatusRecovered',
    CLOSED: 'incStatusClosed',
  } satisfies Labels<string>,
  InsuranceProgramStatus: {
    DRAFT: 'iprogStatusDraft',
    FINALIZED: 'iprogStatusFinalized',
    SUPERSEDED: 'iprogStatusSuperseded',
  } satisfies Labels<string>,
  InternalAuditFindingStatus: {
    open: 'iafStatusOpen',
    closed: 'iafStatusClosed',
  } satisfies Labels<string>,
  KbCategory: {
    product_knowledge: 'kbCategoryProductKnowledge',
    insurer_appetite: 'kbCategoryInsurerAppetite',
    rate_guide: 'kbCategoryRateGuide',
    regulatory_update: 'kbCategoryRegulatoryUpdate',
  } satisfies Labels<string>,
  LeadSource: {
    referral: 'leadSourceReferral',
    website: 'leadSourceWebsite',
    social_media: 'leadSourceSocialMedia',
    campaign: 'leadSourceCampaign',
    tender: 'leadSourceTender',
    bank_partner: 'leadSourceBankPartner',
    strategic_partner: 'leadSourceStrategicPartner',
    ex_customer: 'leadSourceExCustomer',
    renewal: 'leadSourceRenewal',
  } satisfies Labels<string>,
  NeedsAssessmentStatus: {
    DRAFT: 'nadStatusDraft',
    PENDING_REVIEW: 'nadStatusPendingReview',
    REVIEWED: 'nadStatusReviewed',
    APPROVED: 'nadStatusApproved',
    REJECTED: 'nadStatusRejected',
  } satisfies Labels<string>,
  PolicyStatus: {
    PLACEMENT_CONFIRMED: 'policyStatePlacementConfirmed',
    ISSUED: 'policyStateIssued',
    CHECKING_IN_PROGRESS: 'policyStateCheckingInProgress',
    DISCREPANCY: 'policyStateDiscrepancy',
    VERIFIED: 'policyStateVerified',
    DELIVERED: 'policyStateDelivered',
    ACTIVE: 'policyStateActive',
    CANCELLED: 'policyStateCancelled',
    EXPIRED: 'policyStateExpired',
  } satisfies Labels<string>,
  ProspectStatus: {
    qualifying: 'prospStatusQualifying',
  } satisfies Labels<string>,
  ProviderHealthState: {
    HEALTHY: 'provStateHealthy',
    DEGRADED: 'provStateDegraded',
    UNAVAILABLE: 'provStateUnavailable',
    NOT_CONFIGURED: 'provStateNotConfigured',
    CONFIGURED: 'provStateConfigured',
    FAILED: 'provStateFailed',
  } satisfies Labels<string>,
  ProviderHealthStatus: {
    HEALTHY: 'provHealthHealthy',
    DEGRADED: 'provHealthDegraded',
    UNAVAILABLE: 'provHealthUnavailable',
    NOT_CONFIGURED: 'provHealthNotConfigured',
  } satisfies Labels<string>,
  ReconciliationExceptionStatus: {
    open: 'recExcStatusOpen',
    investigating: 'recExcStatusInvestigating',
    resolved: 'recExcStatusResolved',
  } satisfies Labels<string>,
  RenewalStatus: {
    CANCELLED: 'renStatusCancelled',
    RENEWAL_DUE: 'renStatusRenewalDue',
    IN_PROGRESS: 'renStatusInProgress',
    QUOTES_OBTAINED: 'renStatusQuotesObtained',
    RECOMMENDED: 'renStatusRecommended',
    CLIENT_DECISION: 'renStatusClientDecision',
    RENEWED: 'renStatusRenewed',
    LAPSED: 'renStatusLapsed',
  } satisfies Labels<string>,
  RiskRegisterStatus: {
    open: 'rrStatusOpen',
    closed: 'rrStatusClosed',
  } satisfies Labels<string>,
  /** Which screening implementation answered. The three Arabic words moved here verbatim from a
   *  local map inside `/screening-health`, which returned the RAW TOKEN (`built_in`) to an English
   *  reader — the same dead-vocabulary shape owner answer 2 is about, one map over. */
  ScreeningProviderKind: {
    built_in: 'screenProviderBuiltIn',
    on_premise: 'screenProviderOnPremise',
    commercial: 'screenProviderCommercial',
  } satisfies Labels<string>,
  ScreeningAttemptOutcome: {
    NO_MATCH: 'screenOutcomeNoMatch',
    POTENTIAL_MATCH: 'screenOutcomePotentialMatch',
    NOT_CONFIGURED: 'screenOutcomeNotConfigured',
    SCREENING_FAILED: 'screenOutcomeScreeningFailed',
    UNABLE_TO_SCREEN: 'screenOutcomeUnableToScreen',
  } satisfies Labels<string>,
  ScreeningHoldStatus: {
    REVIEW_REQUIRED: 'holdStatusReviewRequired',
    BLOCKED: 'holdStatusBlocked',
  } satisfies Labels<string>,
  ScreeningMatchStatus: {
    pending: 'matchStatusPending',
    cleared: 'matchStatusCleared',
    confirmed: 'matchStatusConfirmed',
  } satisfies Labels<string>,
  SlaPolicyStatus: {
    DRAFT: 'slaPolStatusDraft',
    ACTIVE: 'slaPolStatusActive',
    INACTIVE: 'slaPolStatusInactive',
  } satisfies Labels<string>,
  TimelineEventKind: {
    INTERACTION: 'timelineKindInteraction',
    POLICY: 'timelineKindPolicy',
    CLAIM: 'timelineKindClaim',
    COMPLAINT: 'timelineKindComplaint',
  } satisfies Labels<string>,
  TransactionMonitoringStatus: {
    open: 'tmStatusOpen',
    closed: 'tmStatusClosed',
  } satisfies Labels<string>,
  UpSellStatus: {
    OPEN: 'upsStatusOpen',
    CONVERTED: 'upsStatusConverted',
    DISMISSED: 'upsStatusDismissed',
  } satisfies Labels<string>,
  WatchlistSource: {
    OFAC_SDN: 'wlSourceOfacSdn',
    UN_CONSOLIDATED: 'wlSourceUnConsolidated',
    // Module 15 item 4 — the list the office brings in by hand; `/screening-matches` drew its code.
    JO_NATIONAL: 'm15ListJoNational',
  } satisfies Labels<string>,
  WatchlistSyncRunStatus: {
    running: 'syncRunStatusRunning',
    succeeded: 'syncRunStatusSucceeded',
    failed: 'syncRunStatusFailed',
  } satisfies Labels<string>,
  AssetType: {
    building: 'assetTypeBuilding',
    equipment: 'assetTypeEquipment',
    stock: 'assetTypeStock',
    vehicle: 'assetTypeVehicle',
    other: 'assetTypeOther',
  } satisfies Labels<string>,
  BcpDrScenario: {
    system_outage: 'bcpScenarioSystemOutage',
    office_site_loss: 'bcpScenarioOfficeSiteLoss',
    cyberattack_ransomware: 'bcpScenarioCyberattackRansomware',
    key_staff_unavailability: 'bcpScenarioKeyStaffUnavailability',
    insurer_service_interruption: 'bcpScenarioInsurerServiceInterruption',
  } satisfies Labels<string>,
  ClaimDocType: {
    claim_form: 'claimDocTypeClaimForm',
    police_report: 'claimDocTypePoliceReport',
    medical_report: 'claimDocTypeMedicalReport',
    photo: 'claimDocTypePhoto',
    invoice: 'claimDocTypeInvoice',
    repair_estimate: 'claimDocTypeRepairEstimate',
    expert_report: 'claimDocTypeExpertReport',
    correspondence: 'claimDocTypeCorrespondence',
  } satisfies Labels<string>,
  ComplaintCategory: {
    denied_claim: 'complaintsCatDeniedClaim',
    delayed_issuance: 'complaintsCatDelayedIssuance',
    premium_dispute: 'complaintsCatPremiumDispute',
    unanswered_claim: 'complaintsCatUnansweredClaim',
    other: 'complaintsCatOther',
  } satisfies Labels<string>,
  ConsentPurpose: {
    UNDERWRITING: 'consPurposeOptUnderwriting',
    CLAIMS: 'consPurposeOptClaims',
    MARKETING: 'consPurposeOptMarketing',
    KYC_AML: 'consPurposeOptKycAml',
    SHARING_WITH_INSURER: 'consPurposeOptSharingWithInsurer',
    KEEPING_RECORDS_LONGER: 'drPurposeLongerKeeping',
    OTHER: 'consPurposeOptOther',
    /* Typed on the union as of decision 59 rather than on `string`: the field is a
     * Prisma enum, so the stronger form is available and makes a seventh member a
     * compile error instead of a cell rendering `undefined`. */
  } satisfies Labels<ConsentPurpose>,
  CrossBorderLegalBasis: {
    statutory_exception: 'cbtBasisStatutoryException',
    standard_contractual_clauses: 'cbtBasisStandardContractualClauses',
    explicit_consent: 'cbtBasisExplicitConsent',
  } satisfies Labels<string>,
  DisposalMethod: {
    certified_secure_wipe_nist_800_88:
      'disposalMethodCertifiedSecureWipeNist80088',
    physical_destruction: 'disposalMethodPhysicalDestruction',
    certified_shredding: 'disposalMethodCertifiedShredding',
  } satisfies Labels<string>,
  EndorsementChangeType: {
    add_vehicle: 'endChangeTypeAddVehicle',
    remove_vehicle: 'endChangeTypeRemoveVehicle',
    add_employee: 'endChangeTypeAddEmployee',
    remove_employee: 'endChangeTypeRemoveEmployee',
    address_change: 'endChangeTypeAddressChange',
    sum_insured_increase: 'endChangeTypeSumInsuredIncrease',
    add_location: 'endChangeTypeAddLocation',
    change_beneficiary: 'endChangeTypeChangeBeneficiary',
    coverage_amendment: 'endChangeTypeCoverageAmendment',
    // Written by a cancellation, never chosen from the list.
    cancellation: 'endorsementCancellationLabel',
  } satisfies Labels<string>,
  InteractionChannel: {
    MEETING: 'crmChannelMeeting',
    CALL: 'crmChannelCall',
    EMAIL: 'crmChannelEmail',
    WHATSAPP: 'crmChannelWhatsapp',
    VISIT: 'crmChannelVisit',
    PROPOSAL: 'crmChannelProposal',
    RENEWAL: 'crmChannelRenewal',
    CLAIM: 'crmChannelClaim',
    COMPLAINT: 'crmChannelComplaint',
    SMS: 'crmChannelSms',
    PORTAL: 'crmChannelPortal',
    WRITTEN_NOTICE: 'crmChannelWrittenNotice',
    OTHER: 'crmChannelOther',
  } satisfies Labels<string>,
  PaymentChannelType: {
    bank_transfer: 'pcTypeBankTransfer',
    cheque: 'pcTypeCheque',
    card: 'pcTypeCard',
    cash: 'pcTypeCash',
  } satisfies Labels<string>,
  PrivacyNoticePart: {
    WHO_WE_ARE: 'c1pNoticeWho',
    PURPOSES: 'c1pNoticePurposes',
    RECIPIENTS: 'c1pNoticeRecipients',
    RETENTION: 'c1pNoticeRetention',
    RIGHTS: 'c1pNoticeRights',
  } satisfies Labels<PrivacyNoticePart>,
  PrivacyNoticeTouchpoint: {
    lead_capture: 'pnTouchpointLeadCapture',
    onboarding_kyc: 'pnTouchpointOnboardingKyc',
    needs_risk_assessment: 'pnTouchpointNeedsRiskAssessment',
    rfq_market_placement: 'pnTouchpointRfqMarketPlacement',
    claims: 'pnTouchpointClaims',
    group_medical_life_motor_fleet: 'pnTouchpointGroupMedicalLifeMotorFleet',
    renewal_cross_sell: 'pnTouchpointRenewalCrossSell',
    // 🔴 Item 13: TIGHTENED from `Labels<string>`, which could not be checked for coverage. The
    // union is the api client's own `as const` list, so an eighth touchpoint is a compile error
    // here instead of a raw `lead_capture`-shaped token in the `/privacy-notices` table.
  } satisfies Labels<PrivacyNoticeTouchpoint>,
  RiskRegisterType: {
    operational: 'rrTypeOperational',
    cyber: 'rrTypeCyber',
    financial: 'rrTypeFinancial',
    compliance: 'rrTypeCompliance',
    reputational: 'rrTypeReputational',
  } satisfies Labels<string>,
  RiskTier: {
    low: 'riskTierLow',
    medium: 'riskTierMedium',
    high: 'riskTierHigh',
  } satisfies Labels<string>,
  RoleName: {
    SALES_RELATIONSHIP_OFFICER: 'roleNameSalesRelationshipOfficer',
    PLACEMENT_TECHNICAL_OFFICER: 'roleNamePlacementTechnicalOfficer',
    POLICY_CHECKING_OFFICER: 'roleNamePolicyCheckingOfficer',
    CLAIMS_OFFICER: 'roleNameClaimsOfficer',
    FINANCE_COLLECTIONS_OFFICER: 'roleNameFinanceCollectionsOfficer',
    COMPLIANCE_OFFICER: 'roleNameComplianceOfficer',
    DATA_PROTECTION_OFFICER: 'roleNameDataProtectionOfficer',
    BRANCH_DEPARTMENT_MANAGER: 'roleNameBranchDepartmentManager',
    EXECUTIVE_MANAGEMENT: 'roleNameExecutiveManagement',
    SYSTEM_SECURITY_ADMINISTRATOR: 'roleNameSystemSecurityAdministrator',
    EXTERNAL_AUDITOR: 'roleNameExternalAuditor',
  } satisfies Labels<string>,
  /*
   * OWNER DECISION 59. Both `<select>`s on the new-SLA-policy form rendered their raw
   * stored values, and one option in the source list was ALREADY translated —
   * `slapSourceRegulatory` sat in Arabic beside four English ones.
   *
   * TYPED ON THE UNION, NOT ON `string`, which is stronger than most entries here:
   * `Labels<string>` lets any key type-check and return `undefined` at runtime, while
   * these two make a SIXTH member a compile error. Both vocabularies are closed unions
   * in `lib/sla/sla-policy-api.ts`, so the stronger form is available and is used.
   */
  SlaDurationUnit: {
    MINUTES: 'slapUnitMinutes',
    HOURS: 'slapUnitHours',
    BUSINESS_DAYS: 'slapUnitBusinessDays',
    CALENDAR_DAYS: 'slapUnitCalendarDays',
    MONTHS: 'slapUnitMonths',
  } satisfies Labels<SlaDurationUnit>,
  SlaSourceType: {
    /* REGULATORY's label pre-dates this decision and is UNCHANGED — it is also the
     * reason the other four are bare adjectives rather than noun phrases: «نظامي» is
     * the form the list already had. */
    REGULATORY: 'slapSourceRegulatory',
    INTERNAL_POLICY: 'slapSourceInternalPolicy',
    CONTRACTUAL: 'slapSourceContractual',
    OPERATIONAL: 'slapSourceOperational',
    OTHER: 'slapSourceOther',
  } satisfies Labels<SlaSourceType>,
  TransactionMonitoringPattern: {
    large_premium_payment: 'tmPatternLargePremiumPayment',
    frequent_cancellations: 'tmPatternFrequentCancellations',
    frequent_refunds: 'tmPatternFrequentRefunds',
    third_party_payment_source: 'tmPatternThirdPartyPaymentSource',
    other: 'tmPatternOther',
  } satisfies Labels<string>,
  VendorType: {
    insurer: 'vendTypeInsurer',
    reinsurer: 'vendTypeReinsurer',
    loss_adjuster: 'vendTypeLossAdjuster',
    it_cloud: 'vendTypeItCloud',
    printing_archiving: 'vendTypePrintingArchiving',
    marketing_call_centre: 'vendTypeMarketingCallCentre',
    other: 'vendTypeOther',
  } satisfies Labels<string>,
  InformationAssetType: {
    customer_data: 'infoAssetTypeCustomerData',
    policy_data: 'infoAssetTypePolicyData',
    document_store: 'infoAssetTypeDocumentStore',
    backup: 'infoAssetTypeBackup',
    integration: 'infoAssetTypeIntegration',
    other: 'infoAssetTypeOther',
  } satisfies Labels<string>,
  CommunicationChannel: {
    EMAIL: 'commChannelEmail',
    SMS: 'commChannelSms',
    WHATSAPP: 'commChannelWhatsapp',
    CALL: 'commChannelCall',
    PORTAL: 'commChannelPortal',
    OTHER: 'commChannelOther',
  } satisfies Labels<string>,
  FeedbackContext: {
    post_issuance: 'fbContextPostIssuance',
    post_claim: 'fbContextPostClaim',
    post_renewal: 'fbContextPostRenewal',
  } satisfies Labels<string>,
  RetentionCaseReason: {
    renewal_inactivity: 'retReasonRenewalInactivity',
    lapse_risk: 'retReasonLapseRisk',
  } satisfies Labels<string>,
  RfqInsurerStatus: {
    // OWNER DECISION 167/11 — «جاهز للإرسال», her own word. ⚠️ `satisfies Labels<string>` does NOT
    // demand totality the way a `Record<Union, …>` does, so this map did not fail to compile: the
    // COMPARISON screen's `ENUM_LABEL.RfqInsurerStatus[ins.status]` index did, by TS7053. That is
    // worth noting rather than fixing quietly — this file's own shape cannot catch a missing
    // member, and what caught it was a call site that happened to index with the whole union.
    READY_TO_SEND: 'rfqInsurerStatusReadyToSend',
    SENT: 'rfqInsurerStatusSent',
    VIEWED: 'rfqInsurerStatusViewed',
    QUOTED: 'rfqInsurerStatusQuoted',
    DECLINED: 'rfqInsurerStatusDeclined',
    NO_RESPONSE: 'rfqInsurerStatusNoResponse',
  } satisfies Labels<string>,
} as const;

/**
 * IS THIS `patternType` ONE OF THE FIVE THE SCHEMA DECLARES?
 *
 * `TransactionMonitoringAlert.patternType` is a free `String` in the database — its
 * vocabulary is declared in the schema's own doc comment
 * (`large_premium_payment | frequent_cancellations | frequent_refunds |
 * third_party_payment_source | other`) and nowhere else — so a SIXTH value is
 * representable and `ENUM_LABEL.TransactionMonitoringPattern[x]` would be `undefined`
 * for it. Passing that to `t()` is the notification-bell defect: a count with no words.
 *
 * So the screen narrows with this and falls back the way owner decision 49 prescribes —
 * the stored value rendered AS STORED, visibly machine text, under its own tooltip.
 * `/audit-trail`'s `entityType` is the worked example and this follows it exactly.
 *
 * DERIVED FROM THE MAP, never a second list: a sixth label added above is covered here
 * the moment it is added, which is the whole reason the keys are not restated.
 */
export function isDeclaredTransactionPattern(
  value: string,
): value is keyof typeof ENUM_LABEL.TransactionMonitoringPattern {
  return value in ENUM_LABEL.TransactionMonitoringPattern;
}
