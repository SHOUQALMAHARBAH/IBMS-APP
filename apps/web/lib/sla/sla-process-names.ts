import type { TranslationKey } from '../i18n/translations';

/**
 * 🔴 §3 FINDING 12 — THE OPERATION COLUMN WAS TWENTY `snake_case` IDENTIFIERS.
 *
 * The owner's walk, on `/sla-policies`: *«سياسات مستوى الخدمة هاي الشاشة فيها سبعة مليون معلومة
 * و معجقة بيانات عمود العملية بطلع انجليزي مش بالعربي»*.
 *
 * ⟶ MEASURED ON HER OWN DATABASE: twenty `SlaPolicy` rows, every `processType` a machine
 * identifier (`claim_followup_insurer_response`, `kyc_edd_review`, …) and **every `policyName`
 * an English sentence too** — so the whole first column of that table was English, not one cell
 * of it. ⚠️ And `workflowState` is NULL on all twenty, so the «· state» half of the line never
 * rendered anything at all.
 *
 * ## ⛔ WHY THESE ARE WRITTEN RATHER THAN SLICED
 *
 * Decision 180 ruling 1 says to USE a sentence that already fits before writing a new one, and
 * the search was made: Arabic for several of these processes does exist — scattered through
 * PERMISSION DESCRIPTIONS and individual screens' copy. ⛔ But composing a label out of fragments
 * of those is decision 125's own prohibition («composing her sentence out of two of her
 * strings»), and a permission description is a sentence about who may act, not a name for the
 * act. ⟶ So the twenty are written here under decision 191, as ONE coherent set, and registered
 * in `docs/arabic-written-by-engineer.md` §١٥.
 *
 * ⚠️ AND THE VOCABULARY IS THE PRODUCT'S OWN, NOT NEW WORDS. Every noun in these names was
 * checked to ship already — «اعرف عميلك», «طلبات أصحاب البيانات», «الإتلاف», «الحجوزات
 * القانونية», «التجديد», «الشكاوى», «الموردون», «تقييم الأثر», «مشاركة البيانات», «العقوبات»,
 * «الحوادث», «المطالبات» — so a reader meets the same word here as on the screen that owns each
 * subject. ⛔ A second vocabulary for the same twenty things is the defect this file would
 * otherwise create.
 *
 * ## ⚠️ A TOTAL `Record`, WHICH IS THE POINT
 *
 * `SlaPolicy.processType` is a bare `String` on the api side, so this cannot be a total map over
 * a union — the lookup is `slaProcessName`, which falls back to the STORED value. ⛔ Never
 * `translate()` directly: a missing key renders NOTHING, and an empty cell in the «operation»
 * column reads as «this policy governs no process», which is worse than a raw identifier. That
 * is the `lookupOptional` rule this repository already paid for on `/vendors`.
 */
export const SLA_PROCESS_LABEL_KEY: Record<string, TranslationKey> = {
  claim_followup_insurer_response: 'slaProcClaimFollowupInsurer',
  complaint_resolution: 'slaProcComplaintResolution',
  consent_withdrawal: 'slaProcConsentWithdrawal',
  data_sharing_decision: 'slaProcDataSharingDecision',
  disposal_batch_execution: 'slaProcDisposalBatch',
  dpia_review: 'slaProcDpiaReview',
  dsr_access_deletion: 'slaProcDsrAccessDeletion',
  dsr_correction_objection: 'slaProcDsrCorrectionObjection',
  incident_containment: 'slaProcIncidentContainment',
  incident_senior_management_notification: 'slaProcIncidentNotification',
  kyc_edd_review: 'slaProcKycEdd',
  kyc_standard_review: 'slaProcKycStandard',
  legal_hold_necessity_review: 'slaProcLegalHoldReview',
  quarterly_access_review: 'slaProcQuarterlyAccessReview',
  renewal_workflow_start: 'slaProcRenewalStart',
  /* MODULE 5, OWNER DECISION 211 ANSWER 5 — the office's default time for an insurer to answer a
     request for quotes. The twenty-first name; ⛔ never called legal, because it is the office's. */
  rfq_quote_response: 'slaProcRfqQuoteResponse',
  mandate_link_expiry: 'slaProcMandateLinkExpiry',
  statement_link_reopening: 'slaProcStatementLinkReopening',
  mandate_ending_soon: 'slaProcMandateEndingSoon',
  sanctions_match_review: 'slaProcSanctionsMatchReview',
  service_request_fulfilment: 'slaProcServiceRequest',
  termination_access_revocation: 'slaProcTerminationRevocation',
  // Module 11 — the waits before a deletion, and the staff alert (owner decisions 233, 234, 239, 240).
  erasure_cancellation_window: 'slaProcErasureWindow',
  unattached_paper: 'slaProcUnattachedPaper',
  // Module 8, owner decision 241/5: a paper uploaded for a form and not saved with it.
  unsaved_paper: 'slaProcUnsavedPaper',
  cheque_due_alert: 'slaProcChequeDueAlert',
  deletion_notice_lead: 'slaProcDeletionNoticeLead',
  replaced_medical_report: 'slaProcReplacedReport',
  refused_import_row: 'slaProcRefusedImportRow',
  staff_approval_expiry_alert: 'slaProcStaffExpiryAlert',
  renewal_idle: 'slaProcRenewalIdle',
  lead_erasure_offer: 'slaProcLeadErasureOffer',
  cabinet_inspection: 'c1rDurCabinet',
  application_form_sample: 'c1rDurFormSample',
  data_share_sample: 'c1rDurShareSample',
  electronic_records_review: 'c1rKindElectronic',
  paper_records_review: 'c1rKindPaper',
  retention_schedule_review: 'c1rKindSchedule',
  privacy_notice_review: 'c1rKindNotices',
  data_inventory_review: 'c1rKindInventory',
  processing_register_review: 'c1rKindRegister',
  standards_review: 'c1rKindStandards',
  temporary_permission_longest: 'c1rDurTemporary',
  vendor_annual_review: 'slaProcVendorAnnualReview',
  vendor_termination_access_revocation: 'slaProcVendorRevocation',
};

/**
 * The process in the reader's own language, or the stored identifier when nothing names it.
 *
 * ⛔ THE FALLBACK IS THE STORED VALUE AND NOT AN EMPTY STRING. `SlaPolicy.processType` is a bare
 * `String` column, so a twenty-first process can be seeded without touching this file — and when
 * one is, a reader should meet visibly machine text (owner decision 49) rather than a blank cell
 * that reads as an absent fact.
 */
export function slaProcessName(
  processType: string,
  t: (key: TranslationKey) => string,
): string {
  const key = SLA_PROCESS_LABEL_KEY[processType];
  return key ? t(key) : processType;
}

/**
 * A DURATION UNIT'S WORD — walk finding M14, pattern ن٦.
 *
 * ## ⛔ WHY IT IS HERE AND NOT ON A SCREEN
 *
 * It was a local `UNIT_KEY` + `unitLabel` inside `/sla-policies`, and `/sla-dashboard` rendered
 * its own `${n}d` instead — «1d» and «58d» on an Arabic screen, which her walk names. Copying the
 * map to the second screen would make one fact live in two places, free to disagree the first
 * time a unit is added; ⟶ so it moved here, beside `SLA_PROCESS_LABEL_KEY`, and both read it.
 *
 * ⛔ A TOTAL `Record` over the five units, so a sixth is a COMPILE ERROR rather than a raw
 * `MINUTES` rendered at a reader.
 *
 * ⚠️ AND `slapUnitCalendarDays` IS «أيام» WITH NO QUALIFIER, which is the dictionary's own choice
 * and is why the dashboard's overdue count reads «58 أيام» rather than anything this file invents.
 */
export const SLA_UNIT_LABEL_KEY = {
  MINUTES: 'slapUnitMinutes',
  HOURS: 'slapUnitHours',
  BUSINESS_DAYS: 'slapUnitBusinessDays',
  CALENDAR_DAYS: 'slapUnitCalendarDays',
  MONTHS: 'slapUnitMonths',
} as const satisfies Record<string, TranslationKey>;

/**
 * The word for one unit, falling back to the STORED value.
 *
 * ⛔ Never `translate()` directly — the same rule `slaProcessName` above carries: a missing key
 * renders NOTHING, and an empty cell beside a number reads as «no limit», which is worse than a
 * raw identifier.
 */
export function slaUnitWord(
  unit: string,
  t: (key: TranslationKey) => string,
): string {
  const key = (
    SLA_UNIT_LABEL_KEY as Record<string, TranslationKey | undefined>
  )[unit];
  return key === undefined ? unit : t(key);
}
