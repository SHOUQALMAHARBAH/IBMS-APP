/**
 * THE WORDS OUR OWN CODE WRITES INTO AN AUDIT ROW, beside those the schema already declares.
 *
 * `audit-safe-value.ts` keeps a word only when it is ours. A one-word Latin name (`ahmad`, `SMITH`) has
 * exactly the shape of a field name, of an entity type and of a fixed record id, so shape cannot tell
 * them apart: a list can. A word missing from here costs an encrypted copy; it never costs a name.
 * `audit-vocabulary.guard.spec.ts` reads the call sites and fails when one of ours is missing.
 */

/** Kinds of record that are not a table of their own: a search, a report, a screen that was read. */
export const AUDIT_ENTITY_WORDS: ReadonlySet<string> = new Set([
  'BrokerageStatement',
  'ClaimSearch',
  'ClaimsAnalytics',
  'ClaimsDashboard',
  'CommissionStatement',
  'PartnerShareStatement',
  'ComplianceDashboard',
  'CustomerFile',
  'CustomerMedicalReport',
  'CustomerSearch',
  'DailyActivityReport',
  'DeclaredActPlatformTotal',
  'DocumentSearch',
  'DpoWorkspace',
  'EmployeeSearch',
  'ExecutiveDashboard',
  'FinancialDashboard',
  'FinancialReport',
  'InsuredPersonSearch',
  'InsurerStatement',
  'InternalControlsAuditReport',
  'InternalControlsViolation',
  'KpiDashboard',
  'LeadSearch',
  'LedgerReport',
  'LegacyCustomerImport',
  'OfficeSearch',
  'OutboundEmail',
  'PlanningExport',
  'PolicyDashboard',
  'PolicySearch',
  'PortfolioAnalysis',
  'ProfitabilityAnalysis',
  'ProviderOfficeState',
  'RegulatorCorrespondenceRegister',
  'RfqCommunication',
  'RoleSecurityAttributes',
  'SalesDashboard',
  'SalesPerformance',
  'ScreeningListAgeLimits',
  'SegregationOfDutiesSignal',
  'SlaDashboard',
  'StaffAccessLook',
  'StaffApproval',
  'UserSearch',
  'VendorSearch',
]);

/** What stands in `entityId` when an act was about a list and not about one record. */
export const AUDIT_RECORD_WORDS: ReadonlySet<string> = new Set([
  'all-offices',
  'blocked',
  'book-wide',
  'branch',
  'breaches-register',
  'browse',
  'consents-register',
  'data-inventory-register',
  'dpo-workspace',
  'list',
  'pending',
  'processing-register',
  'queue',
  'requests-register',
  'retention-register',
  'ropa-register',
  'self-approval-audit',
  'summary',
  'timers',
  'vendors-register',
]);

/** Field names of one lower-case word that are no column's name. */
export const AUDIT_FIELD_WORDS: ReadonlySet<string> = new Set([
  'act',
  'added',
  'after',
  'because',
  'before',
  'blocked',
  'boxes',
  'by',
  'cancelled',
  'changed',
  'client',
  'closed',
  'contracts',
  'count',
  'counts',
  'date',
  'declarations',
  'declared',
  'deleted',
  'failed',
  'figures',
  'filed',
  'filled',
  'filters',
  'from',
  'groups',
  'identifiers',
  'imported',
  'incomplete',
  'keys',
  'language',
  'left',
  'line',
  'loaded',
  'matching',
  'mode',
  'months',
  'opened',
  'page',
  'paper',
  'reassembled',
  'records',
  'refused',
  'relaxed',
  'removed',
  'replaced',
  'rescreened',
  'resumed',
  'retained',
  'retired',
  'returned',
  'revoked',
  'route',
  'screened',
  'sent',
  'shortfall',
  'surface',
  'template',
  'term',
  'text',
  'to',
  'total',
  'truncated',
  'unattached',
  'unreadable',
  'unsaved',
  'uploaded',
  'via',
  'view',
  'withdrawn',
  'workflow',
  'workflows',
  'nationalId',
  // MODULE 8 — a means of payment switched on or off, and what a bank statement's matching left.
  'switchedOn',
  'matchedLines',
  'differencesRaised',
]);

const words = (text: string): string[] => text.trim().split(/\s+/);

/**
 * The closed sets this code keeps in text columns: a state, a kind, a process, a screen. Without them a
 * complaint's «resolved» would leave the row and stand in the vault, and the auditor would lose it.
 *
 * ⛔ Nothing here speaks about a person's health or family, and no disability word may be added: such a
 * word says something about HIM, whoever wrote it.
 */
export const AUDIT_VALUE_WORDS: ReadonlySet<string> = new Set([
  // Processes with a deadline, and who is told when one passes.
  ...words(`
    claim_followup_insurer_response complaint_resolution consent_withdrawal data_sharing_decision
    deletion_notice_lead disposal_batch_execution dpia_review dsr_access_deletion
    dsr_correction_objection erasure_cancellation_window incident_containment
    incident_senior_management_notification kyc_edd_review kyc_standard_review
    lead_erasure_offer renewal_idle
    legal_hold_necessity_review mandate_link_expiry statement_link_reopening quarterly_access_review refused_import_row
    renewal_workflow_start replaced_medical_report rfq_quote_response sanctions_match_review
    service_request_fulfilment staff_approval_expiry_alert termination_access_revocation
    unattached_paper unsaved_paper cheque_due_alert vendor_annual_review vendor_termination_access_revocation
    BRANCH_DEPARTMENT_MANAGER CUSTOMER_RETENTION DPO_AND_LEGAL_COUNSEL IT_MANAGEMENT
    INSURANCE_COMPANY_ADMINISTRATOR INSURER_PORTAL_USER OFFICE_ADMINISTRATOR PLATFORM_OPERATOR
    SLA_PAUSED SLA_RESUMED REQUEST_CANCELLED WITHDRAWAL_RECORDED`),
  // The five things a privacy notice says.
  ...words(`WHO_WE_ARE PURPOSES RECIPIENTS RETENTION RIGHTS`),
  // States and kinds.
  ...words(`
    outstanding paid reversed closed in_progress fulfilled cancelled investigating resolved active
    disabled low medium high critical operational cyber financial compliance reputational
    large_premium_payment frequent_cancellations frequent_refunds third_party_payment_source
    claim_form police_report medical_report photo repair_estimate expert_report correspondence
    signature e-signature email_confirmation motor property medical liability marine other
    denied_claim delayed_issuance premium_dispute unanswered_claim management regulator
    dispute_resolution_committee post_issuance post_claim post_renewal renewal_inactivity lapse_risk
    certificate copy change add_vehicle remove_vehicle add_employee remove_employee address_change
    sum_insured_increase add_location change_beneficiary coverage_amendment short_period pro_rata
    premium_reduction coverage_change overpayment bank_transfer cheque card cash in out
    requires_manager_approval approved_above_threshold statutory_exception
    standard_contractual_clauses explicit_consent portal courier in_person coverage price
    financialStrength claimsService policyConditions building equipment stock vehicle customer_data
    policy_data document_store backup integration system_outage office_site_loss
    cyberattack_ransomware key_staff_unavailability insurer_service_interruption product_knowledge
    insurer_appetite rate_guide regulatory_update reinsurer loss_adjuster it_cloud
    printing_archiving marketing_call_centre lead_capture onboarding_kyc needs_risk_assessment
    rfq_market_placement group_medical_life_motor_fleet renewal_cross_sell referral social_media
    campaign tender bank_partner strategic_partner ex_customer renewal confirmed revoked manual sweep
    Personal_Data_Protection_Unit reconciled recorded exception_raised exception_exists
    WRITING SIGNING SIGNED COPY_GIVEN CUSTOMER_DETAILS CUSTOMER_FILE MARKETING_CONSENT OTHER_CONSENT
    RISK_TIER_NOT_ASSIGNED NO_SIGNED_DPA DPO_HAS_NOT_APPROVED NO_VENDOR NOT_IN_FORCE IN_FORCE
    NO_KYC_FILE NO_TERM_ON_RECORD RENEWAL_PENDING MASTER LOCAL REGISTERED_COMPANY OFFICE_LOCAL
    AGREEMENT GLOBAL_CATALOGUE SHARED OFFICE PLATFORM NOT_STATED OFFICE_DAYS LEGACY_IMPORT
    INTERNAL_STANDARD OWNED_BY_AGREEMENT SENT FAILED SEND_FAILED NOT_CONFIGURED NOT_CONNECTED
    NOT_ENABLED LINKED ALREADY_LINKED DEPARTMENT_CONFLICT USER_NOT_FOUND EMPLOYEE_NOT_FOUND
    CREDENTIAL_REJECTED MUST_CHANGE_PASSWORD PASSWORD_RESET REFUSED PASSED NO_MATCH DONE PARTLY_DONE
    MFA_ENROLLMENT_OWED_FLAG_WITHOUT_CREDENTIAL mandatory_first_change self_service
    marketing_consent_no_record
    marketing_consent_withdrawn
    NEVER_SCREENED CONFIRMED_SANCTIONS_MATCH CONFIRMED_PEP_MATCH CONFIRMED_WATCHLIST_MATCH
    PENDING_MATCH_REVIEW UNRESOLVED_SCREENING POTENTIAL_MATCH SCREENING_STALE
    IDENTITY_CHANGED_SINCE_SCREENING LIST_UPDATED_SINCE_SCREENING exact fuzzy
    BEFORE_THE_LAW AWAITING_INSURER DEEMED_ACCEPTED MORE_INFORMATION below_threshold_auto
    TENANT_MISMATCH confirmed_sanctions_match SUSPEND LIFT_SUSPENSION ATTACH_SIGNED_COPY letter
    sent-file now DSR SCREENING_CASE
    organization_administrator_invitation password_reset mailbox_test mandate_request
    mandate_withdrawal_link privacy_notice_change policy_end_notice admin_revoked`),
  // The standard lines of insurance, as the catalogue spells them.
  ...words(`MOTOR_TPL_COMPULSORY MOTOR_COMPREHENSIVE TRAVEL`),
  // Which of our own screens was read, and what set a figure going again.
  ...words(`
    360 claims-list claims-queue claim-sent-to-company claim-adjuster claim-company-decision
    claim-customer-told claim-closure claim-followup-resolve claim-customer-contact claim-closed
    company-own-registry-record financial-report-summary kpi-dashboard-summary loss-ratio-breakdown
    sla-dashboard-summary sla-dashboard-timers workflow-history versions entry
    rfq rfq-list communications`),
  // Two whole sentences this code writes itself.
  'existing assignments unchanged',
  '[redacted — auto-logged from a Policy Checking discrepancy; see PolicyChecking.discrepancyDetail, itself excluded from the audit trail]',
]);
