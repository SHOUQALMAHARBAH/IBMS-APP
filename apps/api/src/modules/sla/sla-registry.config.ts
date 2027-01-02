import type { SlaDuration } from '../../common/business-days.util';

/**
 * The machine-readable registry ibms-brain/meta/lex/pdpl-sla-timers.md asks
 * for: "This file [the lex table] is the source for that registry until one
 * exists in code — when it does, this table should be generated from it, not
 * maintained by hand in two places." This is that registry — backlog A.8.
 *
 * Each entry transcribes one row of that lex table's SLA registry, plus its
 * escalation path as an ordered list of stages. A stage's `offset` is signed
 * and relative to the workflow's own SLA due date (0 = the deadline itself);
 * a negative offset is an early-warning stage before the deadline (e.g.
 * DSR's T-3-business-days DPO alert). `escalateTo` is `null` where the
 * source table's Escalation column is "—" — the stage still exists (so the
 * deadline itself is a queryable, sweep-checked row, per the lex rule) even
 * though no named escalation target follows it.
 *
 * `escalateTo` values are free text (`SlaTimer.escalatedTo` has no enum/FK
 * constraint — see schema.prisma's comment "role or user escalated to").
 * Only `'DATA_PROTECTION_OFFICER'` matches a real `RoleName` today; the
 * others (General Manager, IT management, Customer Retention, Legal
 * Counsel) name a function the lex table calls out that has no
 * corresponding RBAC role yet — see
 * ibms-brain/meta/context/roles-and-segregation-of-duties.md, which does
 * not mention any of them. Resolving a free-text target to a real
 * recipient (a role, a user, a distribution list) is a notification-system
 * concern this repo doesn't have yet (same gap as A.1's "no email provider"
 * — see README.md § Known gaps).
 *
 * Citations: the lex table row is the primary, verified source for every
 * SLA value here. The secondary citation per entry is the module-level
 * governing document from ibms-brain/meta/context/pcms-privacy-modules.md's
 * table — this file does not invent a PRIV-SRS-01 section number beyond
 * what that map already states, per that context file's own rule ("this
 * brain cross-references [PRIV-*], it never restates them as a second
 * source of truth").
 */

/**
 * 🔴 WHAT THESE NUMBERS ARE FOR NOW — MODULE 2 QUALITY CRITERION 5, «ولا رقمَ مهلةٍ في
 * الكود». Message 74 row 9, and this paragraph is the row's own answer.
 *
 * ## THE ROLE, SAID EXACTLY
 *
 * **This file is the SEED's baseline and nothing else.** `SLA_POLICY_SEEDS` is built from it
 * once, by `buildSlaPolicySeed`, and the `SlaPolicy` ROWS are what every live deadline is
 * computed from. ⛔ Nothing here is consulted to decide when a thing is due.
 *
 * ## ⚠️ AND THAT WAS **NOT** TRUE UNTIL THIS ROW
 *
 * `resolveDueAt` fell back to `computeDueAtFromRegistry` whenever no `SlaPolicy` row was in
 * force — so a deadline WAS evaluated from a number in this file, which is exactly what
 * criterion 5 names. ⟶ It refuses now, by name (`SLA_POLICY_NOT_IN_FORCE`).
 *
 * ⚠️ AND THE REFUSAL IS SAFE BECAUSE IT WAS MEASURED FIRST: **20 workflows in this registry,
 * 20 in `SLA_POLICY_SEEDS`, and not one registry entry without a seeded policy** (measured
 * 2026-12-16). The fallback was unreachable on any seeded database and reachable on an unseeded
 * one — where silently computing a statutory deadline from a compile-time constant is the worse
 * of the two outcomes, because nothing on any screen would say so.
 *
 * ## ⚠️ WHAT STILL READS THESE NUMBERS, AND WHY THAT IS NOT THE SAME THING
 *
 * Two sites read a duration to DISPLAY it, and `check:sla-numbers-in-code` declares both with
 * their reasons rather than counting them:
 *
 *   * `sla-dashboard.config.ts` — a timer's `configuredDuration`, and **a policy takes
 *     precedence** where one exists; the registry answers only for a timer that has none.
 *   * `home.service.ts` — the denominator of a limit bar, which is a figure a reader SEES and
 *     not a date anything is measured against.
 *
 * ⛔ Neither computes a due date. The distinction is the whole of criterion 5: «رقمَ مهلةٍ في
 * الكود» is a number a DEADLINE is evaluated from, and a number drawn beside a bar is a label.
 */
export interface SlaEscalationStage {
  offset: SlaDuration;
  escalateTo: string | null;
}

export interface SlaRegistryEntry {
  workflowName: string;
  label: string;
  /** Polymorphic `SlaTimer.entityType` / `AuditLogEntry.entityType` value
   * this workflow's timers are scoped to. */
  entityType: string;
  /** The default SLA duration — used by `computeSlaDueAt()` when a caller
   * has no domain-specific due-date field of its own to read instead (see
   * SlaTimerService's header comment for which of the 14 that applies to). */
  duration: SlaDuration;
  /** M08's regulatory-channel fast-track: 1 business day instead of the
   * standard 3. The only one of the 14 rows with a conditional duration. */
  regulatoryChannelDuration?: SlaDuration;
  escalationStages: readonly SlaEscalationStage[];
  citation: string;
}

const DSR_ESCALATION_STAGES: readonly SlaEscalationStage[] = [
  // "auto-escalate ... to the DPO ... any DSR within 3 business days of SLA
  // expiry that is not yet Closed" (pdpl-sla-timers.md rationale, quoting
  // PRIV-SRS-01).
  {
    offset: { value: -3, unit: 'businessDays' },
    escalateTo: 'DATA_PROTECTION_OFFICER',
  },
  // "... and, after 3 additional days, to the General Manager" — 3 business
  // days after the T-3 stage lands exactly on the SLA due date itself.
  { offset: { value: 0, unit: 'businessDays' }, escalateTo: 'GENERAL_MANAGER' },
];

/*
 * 🔴 OWNER DECISION 137 — EVERY DURATION SPLITS IN TWO, AND THIS REGISTRY IS WHAT IT LANDS ON.
 * ⛔ MODULE 2, AND NOT BUILT IN THIS BATCH — copy only, by her own instruction.
 *
 * «كل مُدّة لها مادة في القانون أو التعليمات تُحفَظ برقم مادتها وصفحتها، ويراها المكتب في
 * الجدول ولا يعدّلها ولا يحذفها؛ وكل مُدّة بلا مادة يضبطها المكتب بصلاحية، والتعديل يُضاف
 * سلسلةً ولا يمحو القديم، والمعاملة تمشي على الرقم الذي بدأت عليه.»
 *
 * THREE THINGS IT WILL REQUIRE, NAMED HERE SO THEY ARE NOT DISCOVERED LATE:
 *
 *   1. A duration with a statutory article is READ-ONLY to the office and carries its article
 *      and printed page — the `LegalValue` shape, not this one. Changing it is ours
 *      (decision 135), never the office's.
 *   2. A duration WITHOUT an article is the office's to set under a permission, and editing it
 *      APPENDS a new row rather than overwriting — «والتعديل يُضاف سلسلةً ولا يمحو القديم».
 *   3. ⚠️ **A transaction runs on the figure it STARTED on** — «القديم مع القديم والجديد مع
 *      الجديد». That is a behaviour change to something already built, and she took it knowing
 *      so: `sla-timer.service.ts:247` reads `findActiveFor` with no `at`, which is TODAY's
 *      date, so a duration changed mid-case would move a deadline already running.
 *
 * AND MODULE 2 OWES A MEASUREMENT FIRST: the 12 rows here marked `REGULATORY` claim a statute,
 * and each must be checked against the instrument's own text before it is locked read-only —
 * locking a wrong article is worse than leaving it editable.
 */
export const SLA_REGISTRY: readonly SlaRegistryEntry[] = [
  {
    workflowName: 'consent_withdrawal',
    label: 'Consent withdrawal reflected in register',
    entityType: 'ConsentRecord',
    duration: { value: 2, unit: 'businessDays' },
    escalationStages: [
      { offset: { value: 0, unit: 'businessDays' }, escalateTo: null },
    ],
    citation:
      'pdpl-sla-timers.md row "Consent withdrawal (M03)"; PRIV-STD-01 §6.3, PRIV-SOP-04',
  },
  {
    workflowName: 'dsr_access_deletion',
    label: 'DSR — Access / Deletion',
    entityType: 'DataSubjectRequest',
    // Access-only +15 business-day extension is a domain-level re-basing of
    // slaDueAt (extensionReason logged) — out of scope for this generic
    // registry entry; see SlaTimerService's header comment.
    duration: { value: 15, unit: 'businessDays' },
    escalationStages: DSR_ESCALATION_STAGES,
    citation:
      'pdpl-sla-timers.md row "DSR — Access / Deletion (M04)"; PRIV-STD-01 §6.4, PRIV-SOP-05',
  },
  {
    workflowName: 'dsr_correction_objection',
    label: 'DSR — Correction / Objection',
    entityType: 'DataSubjectRequest',
    duration: { value: 10, unit: 'businessDays' },
    escalationStages: DSR_ESCALATION_STAGES,
    citation:
      'pdpl-sla-timers.md row "DSR — Correction / Objection (M04)"; PRIV-STD-01 §6.4, PRIV-SOP-05',
  },
  {
    workflowName: 'termination_access_revocation',
    label: 'Termination access revocation',
    entityType: 'AccessDeprovisioningChecklist',
    duration: { value: 0, unit: 'hours' }, // same business day as trigger
    escalationStages: [
      { offset: { value: 24, unit: 'hours' }, escalateTo: 'IT_MANAGEMENT' },
    ],
    citation:
      'pdpl-sla-timers.md row "Termination access revocation (M05)"; PRIV-STD-02, PRIV-SOP-01/02/03',
  },
  {
    workflowName: 'quarterly_access_review',
    label: 'Quarterly access review',
    entityType: 'AccessRecertificationCycle',
    duration: { value: 15, unit: 'businessDays' },
    escalationStages: [
      { offset: { value: 0, unit: 'businessDays' }, escalateTo: null },
    ],
    citation:
      'pdpl-sla-timers.md row "Quarterly access review (M05)"; PRIV-STD-02, PRIV-SOP-01/02/03',
  },
  {
    workflowName: 'disposal_batch_execution',
    label: 'Disposal batch execution',
    entityType: 'DisposalBatch',
    duration: { value: 30, unit: 'calendarDays' },
    escalationStages: [
      // "Feeds KPI: % disposal batches completed within 30 days" — no named
      // escalation target, but still a sweep-checked deadline.
      { offset: { value: 0, unit: 'calendarDays' }, escalateTo: null },
    ],
    citation:
      'pdpl-sla-timers.md row "Disposal batch execution (M06)"; PRIV-STD-03, PRIV-SOP-07/08',
  },
  {
    workflowName: 'legal_hold_necessity_review',
    label: 'Legal Hold necessity review',
    entityType: 'LegalHold',
    duration: { value: 6, unit: 'months' },
    escalationStages: [
      {
        offset: { value: 0, unit: 'months' },
        escalateTo: 'DPO_AND_LEGAL_COUNSEL',
      },
    ],
    citation:
      'pdpl-sla-timers.md row "Legal Hold necessity review (M06)"; PRIV-STD-03, PRIV-SOP-07/08',
  },
  {
    workflowName: 'vendor_annual_review',
    label: 'Vendor annual review (Medium/High tier)',
    entityType: 'Vendor',
    duration: { value: 12, unit: 'months' },
    escalationStages: [
      { offset: { value: 0, unit: 'months' }, escalateTo: null },
    ],
    citation:
      'pdpl-sla-timers.md row "Vendor annual review (M07)"; PRIV-STD-04, PRIV-SOP-10',
  },
  {
    workflowName: 'vendor_termination_access_revocation',
    label: 'Vendor access revocation on termination',
    entityType: 'Vendor',
    duration: { value: 2, unit: 'businessDays' },
    escalationStages: [
      { offset: { value: 0, unit: 'businessDays' }, escalateTo: null },
    ],
    citation:
      'pdpl-sla-timers.md row "Vendor access revocation on termination (M07)"; backlog Part C #71 (no independent PRIV-SOP figure identified beyond the backlog\'s own "2 business days" text — the M03 consent-withdrawal sourcing precedent)',
  },
  {
    workflowName: 'data_sharing_decision',
    label: 'Data sharing decision',
    entityType: 'DataSharingApproval',
    duration: { value: 3, unit: 'businessDays' },
    regulatoryChannelDuration: { value: 1, unit: 'businessDays' },
    escalationStages: [
      { offset: { value: 0, unit: 'businessDays' }, escalateTo: null },
    ],
    citation:
      'pdpl-sla-timers.md row "Data sharing decision (M08)"; PRIV-STD-04 §6.1/§6.5, PRIV-SOP-06',
  },
  {
    workflowName: 'incident_containment',
    label: 'Incident containment (critical severity)',
    entityType: 'IncidentReport',
    duration: { value: 4, unit: 'hours' },
    escalationStages: [
      { offset: { value: 0, unit: 'hours' }, escalateTo: null },
    ],
    citation:
      'pdpl-sla-timers.md row "Incident containment (M09)"; Governing Policy §12, PRIV-SOP-09',
  },
  {
    workflowName: 'incident_senior_management_notification',
    label: 'Material incident — Senior Management notification',
    entityType: 'IncidentReport',
    duration: { value: 1, unit: 'hours' },
    escalationStages: [
      { offset: { value: 0, unit: 'hours' }, escalateTo: null },
    ],
    citation:
      'pdpl-sla-timers.md row "Material incident — Senior Management notification (M09)"; Governing Policy §12, PRIV-SOP-09',
  },
  {
    workflowName: 'dpia_review',
    label: 'DPIA screening review',
    entityType: 'DpiaScreening',
    duration: { value: 5, unit: 'businessDays' },
    escalationStages: [
      { offset: { value: 0, unit: 'businessDays' }, escalateTo: null },
    ],
    citation:
      'pdpl-sla-timers.md row "DPIA screening review (M10)"; PRIV-STD-01 §6.6',
  },
  {
    workflowName: 'renewal_workflow_start',
    label: 'Renewal workflow start',
    entityType: 'RenewalCase',
    // Default lead time; RenewalCase.leadTimeDays is per-case configurable —
    // callers with a non-default lead time should pass their own dueAt
    // rather than call computeSlaDueAt() with this default.
    duration: { value: 90, unit: 'calendarDays' },
    escalationStages: [
      {
        offset: { value: 0, unit: 'calendarDays' },
        escalateTo: 'CUSTOMER_RETENTION',
      },
    ],
    citation:
      'pdpl-sla-timers.md row "Renewal workflow start"; IBMS_Full_Scope_Context_Document.docx Part 3.9',
  },
  {
    workflowName: 'claim_followup_insurer_response',
    label: 'Claim follow-up (insurer non-response)',
    entityType: 'Claim',
    // Configurable per line — 9 days is the lex table's example, not a fixed
    // rule; callers should pass their own dueAt when a line has a different
    // configured follow-up window.
    duration: { value: 9, unit: 'calendarDays' },
    escalationStages: [
      {
        offset: { value: 0, unit: 'calendarDays' },
        escalateTo: 'CLAIMS_OFFICER',
      },
    ],
    citation:
      'pdpl-sla-timers.md row "Claim follow-up (insurer non-response)"; IBMS_Full_Scope_Context_Document.docx Part 3.5 (Claims); see also ClaimFollowUpAlert in schema.prisma',
  },
  // Backlog Part C #3-4 (Customer Acquisition/Onboarding) asks for "a
  // separate, longer SLA" on the EDD path, but — unlike every entry above —
  // NEITHER of these two rows has a source in pdpl-sla-timers.md's registry
  // (that table is PDPL-driven; KYC/EDD turnaround is a CBJ AML
  // customer-due-diligence timing question, a different regulatory domain
  // entirely). The durations below are a drafted default, not a sourced
  // fact: 5 business days standard reuses this same table's DPIA-review
  // figure as a reasonable "compliance review turnaround" analog; 15
  // business days EDD reuses the DSR figure as the established "long"
  // analog for a deeper review. Tracked as a brain gap in
  // ibms-brain/meta/lex/kyc-aml-sla-timers.md (filed via `/brain-gap`) —
  // do not cite this pair as PRIV-SOP/PRIV-STD-sourced in a PR the way the
  // other 14 rows are.
  {
    workflowName: 'kyc_standard_review',
    label: 'KYC compliance review (standard)',
    entityType: 'KYCRecord',
    duration: { value: 5, unit: 'businessDays' },
    escalationStages: [
      { offset: { value: 0, unit: 'businessDays' }, escalateTo: null },
    ],
    citation:
      'DRAFT, UNSOURCED — see ibms-brain/meta/lex/kyc-aml-sla-timers.md (no PRIV-SOP/PRIV-STD or pdpl-sla-timers.md row covers KYC/AML review turnaround)',
  },
  {
    workflowName: 'kyc_edd_review',
    label: 'KYC compliance review (enhanced due diligence)',
    entityType: 'KYCRecord',
    duration: { value: 15, unit: 'businessDays' },
    escalationStages: [
      {
        offset: { value: 0, unit: 'businessDays' },
        escalateTo: 'COMPLIANCE_OFFICER',
      },
    ],
    citation:
      'DRAFT, UNSOURCED — see ibms-brain/meta/lex/kyc-aml-sla-timers.md (no PRIV-SOP/PRIV-STD or pdpl-sla-timers.md row covers KYC/AML EDD review turnaround)',
  },
  // Backlog Part C #49 (Sanctions/PEP screening, Domain F). Same DRAFT,
  // UNSOURCED caveat as the two KYC rows above — and for the same reason:
  // ibms-brain/meta/lex/kyc-aml-sla-timers.md covers KYC review turnaround
  // and re-KYC cadence, but NOTHING in the brain or in pdpl-sla-timers.md
  // names a turnaround for adjudicating a sanctions-list match. Filed via
  // `/brain-gap`; do not cite this row as PRIV-SOP/PRIV-STD-sourced.
  //
  // Why it exists at all: fuzzy matching over-fires by construction, so the
  // whole design rests on a human working the queue. Without a tracked
  // deadline "a person decides" degrades to "a pending row nobody is
  // accountable for", which is the failure mode pdpl-sla-timers.md exists to
  // prevent. 3 business days is DRAFTED as tighter than the 5-day standard
  // KYC review, because an unadjudicated sanctions candidate on a LIVE
  // customer is a live exposure, not a queued onboarding step.
  {
    workflowName: 'sanctions_match_review',
    label: 'Sanctions match review (Compliance adjudication)',
    entityType: 'ScreeningMatch',
    duration: { value: 3, unit: 'businessDays' },
    escalationStages: [
      {
        offset: { value: 0, unit: 'businessDays' },
        escalateTo: 'COMPLIANCE_OFFICER',
      },
    ],
    citation:
      'DRAFT, UNSOURCED — see ibms-brain/meta/lex/kyc-aml-sla-timers.md (no PRIV-SOP/PRIV-STD or pdpl-sla-timers.md row covers sanctions-match adjudication turnaround)',
  },
  // Backlog Part C #41 (Customer Requests, Domain E). Like the two KYC rows
  // above — but UNLIKE the 14 PDPL rows — this has NO source in
  // pdpl-sla-timers.md's registry: a customer-service-request turnaround is a
  // published service-standard / contractual courtesy target, not a PDPL
  // statutory SLA, and Part 3.8 of the context document names no figure. The
  // 5-business-day default below is a DRAFTED analog (the same figure this
  // table already uses for DPIA review / KYC standard as a reasonable
  // "internal review turnaround"). The backlog line explicitly names
  // `SlaTimer`, so it is tracked here (not merely as a KPI); replace with a
  // sourced figure when a broker service charter / SOP supplies one. Filed as
  // a brain gap in ibms-brain/meta/context/customer-service-lifecycle.md.
  {
    workflowName: 'service_request_fulfilment',
    label: 'Customer service request fulfilment',
    entityType: 'ServiceRequest',
    duration: { value: 5, unit: 'businessDays' },
    escalationStages: [
      {
        offset: { value: 0, unit: 'businessDays' },
        escalateTo: 'BRANCH_DEPARTMENT_MANAGER',
      },
    ],
    citation:
      'DRAFT, UNSOURCED — no PRIV-SOP/PRIV-STD or pdpl-sla-timers.md row covers customer-service-request turnaround; Part 3.8 names no figure. See ibms-brain/meta/context/customer-service-lifecycle.md',
  },
  // Backlog Part C #42 (Complaints Management, Domain E). Like the KYC and
  // service-request rows above, this has NO source in pdpl-sla-timers.md's
  // registry: a customer-complaint resolution turnaround is a CBJ insurance
  // conduct-of-business matter (the CBJ Insurance Dispute Resolution
  // Committee, which `EscalationRecord` routes to, is a real CBJ mechanism),
  // NOT a PDPL statutory SLA — and Part 3.8 of the context document names no
  // figure. 10 business days below is a DRAFTED analog (this table's DSR
  // correction/objection figure, a reasonable "substantive response"
  // window). The backlog line explicitly names `SlaTimer`, so it is tracked
  // here (with the nightly escalation sweep to the internal supervisor);
  // replace with a sourced figure when a CBJ complaint-handling instruction
  // or a broker SOP supplies one. Filed as a brain gap in
  // ibms-brain/meta/context/customer-service-lifecycle.md.
  {
    workflowName: 'complaint_resolution',
    label: 'Customer complaint resolution',
    entityType: 'Complaint',
    duration: { value: 10, unit: 'businessDays' },
    escalationStages: [
      {
        offset: { value: 0, unit: 'businessDays' },
        escalateTo: 'BRANCH_DEPARTMENT_MANAGER',
      },
    ],
    citation:
      'DRAFT, UNSOURCED — no PRIV-SOP/PRIV-STD or pdpl-sla-timers.md row covers customer-complaint resolution turnaround; Part 3.8 names no figure (CBJ conduct-of-business, not PDPL). See ibms-brain/meta/context/customer-service-lifecycle.md',
  },
  /*
   * 🔴 OWNER DECISION 211 ANSWER 5 (module 5) — THE GENERAL FIGURE FOR AN INSURER'S ANSWER TO A
   * REQUEST FOR QUOTES. «يبقى ٩، ويخرج من الكود إلى جدول المُدد، ولا يُسمّى قانونياً.»
   *
   * It WAS `RFQ.followUpThresholdDays Int @default(9)`: a number in the SCHEMA, applied by the
   * database to every company and every office when a request named none. It is the SEED's
   * baseline for one more `SlaPolicy` row now, like every entry above, and `RfqService.create`
   * reads the ROW in force — refusing by name when there is none, never falling back to this 9
   * (module 2 quality criterion 5; `check:sla-numbers-in-code`).
   *
   * ⛔ NOT A TIMER. No `SlaTimer` is started under this name: the follow-up alert is
   * `RfqFollowUpScheduler`'s, on the per-request column, counted on the INSURER's working week
   * (decision 200 ruling 2). So it carries NO escalation stage — a stage is a thing a timer
   * fires — and `sla-registry.coverage.spec.ts` lists it as escalated elsewhere — the same shape
   * `claim_followup_insurer_response` has.
   *
   * ⚠️ BUSINESS days, where the claim follow-up above says calendar: the column this replaces has
   * been counted in business days since it shipped (`rfq.service.ts`, «business-day
   * `followUpThresholdDays`»), and her answer says «٩ أيام عمل».
   *
   * A company with its own agreed figure carries it on `InsurerAgreement.quoteResponseDays`.
   * Replacing this general figure with that one when a request is created is MODULE 6's wiring
   * (module 5 Part 3) and is recorded in that module's paper, not built here.
   */
  {
    workflowName: 'rfq_quote_response',
    label: 'Insurer response to a request for quotes',
    entityType: 'RFQ',
    duration: { value: 9, unit: 'businessDays' },
    escalationStages: [],
    citation:
      'Owner decision 211 answer 5 (2026-12-24): an office default of 9 working days, editable by the office, not a legal period. See docs/questions-for-owner-module-05.md',
  },
  {
    workflowName: 'mandate_link_expiry',
    label: 'Mandate link sent to the customer',
    entityType: 'Mandate',
    duration: { value: 7, unit: 'calendarDays' },
    escalationStages: [],
    citation:
      'Owner decision 218 answer 1: the link that asks a customer to confirm a mandate works for 7 days, an office default editable by the office, not a legal period. See docs/questions-for-owner-module-04.md',
  },
  {
    workflowName: 'statement_link_reopening',
    label: 'Statement link, after its first opening',
    entityType: 'CustomerStatement',
    duration: { value: 3, unit: 'calendarDays' },
    escalationStages: [],
    citation:
      'Owner decision 251: the link of a statement of account opens again for 3 days from its first opening, an office default editable by the office, not a legal period.',
  },
  {
    workflowName: 'mandate_ending_soon',
    label: 'A mandate is about to end',
    entityType: 'Mandate',
    duration: { value: 30, unit: 'calendarDays' },
    escalationStages: [],
    citation:
      'Owner decision 236 (module 4, question 10): a mandate is listed as about to end 30 days before its end, an office default editable by the office, not a legal period.',
  },
  {
    workflowName: 'erasure_cancellation_window',
    label: 'Wait between an approved erasure and its running',
    entityType: 'DisposalBatchItem',
    duration: { value: 7, unit: 'calendarDays' },
    escalationStages: [],
    citation:
      "Owner decision 240 (seven days to change one's mind): not a legal period, an office default it may lengthen and not shorten. See docs/questions-for-owner-module-11.md",
  },
  {
    workflowName: 'unattached_paper',
    label: 'A co-brokerage paper attached to no agreement',
    entityType: 'CoBrokeragePaper',
    duration: { value: 7, unit: 'calendarDays' },
    escalationStages: [],
    citation:
      'Owner decision 233/2: deleted after seven days, not a legal period, an office default it may lengthen and not shorten. See docs/questions-for-owner-module-11.md',
  },
  {
    workflowName: 'unsaved_paper',
    label: 'A paper uploaded for a form and not saved with it',
    entityType: 'UnsavedPaper',
    duration: { value: 7, unit: 'calendarDays' },
    escalationStages: [],
    citation:
      'Owner decision 241/5: deleted after seven days, as in decision 233/2; not a legal period, an office default it may lengthen and not shorten. See docs/questions-for-owner-module-8.md',
  },
  {
    workflowName: 'cheque_due_alert',
    label: 'Alert before the date of a cheque',
    entityType: 'Cheque',
    duration: { value: 3, unit: 'calendarDays' },
    escalationStages: [],
    citation:
      'Module 8 item 6 («the office sets how early»): not a legal period, an office default. See docs/questions-for-owner-module-08.md',
  },
  {
    workflowName: 'deletion_notice_lead',
    label: 'Notice before a deletion',
    entityType: 'RecordDeletionNotice',
    duration: { value: 2, unit: 'calendarDays' },
    escalationStages: [],
    citation:
      'Owner decision 233/2: the notice comes two days before, not a legal period, an office default it may lengthen and not shorten. See docs/questions-for-owner-module-11.md',
  },
  {
    workflowName: 'replaced_medical_report',
    label: 'A medical report that was replaced',
    entityType: 'ReplacedMedicalReport',
    duration: { value: 7, unit: 'calendarDays' },
    escalationStages: [],
    citation:
      'Owner decision 234: deleted seven days after it was replaced, not a legal period, an office default it may lengthen and not shorten. See docs/questions-for-owner-module-11.md',
  },
  {
    workflowName: 'refused_import_row',
    label: 'A refused import row nobody corrected',
    entityType: 'LegacyImportIssue',
    duration: { value: 30, unit: 'calendarDays' },
    escalationStages: [],
    citation:
      'Owner decision 234: deleted after thirty days, not a legal period, an office default it may lengthen and not shorten. See docs/questions-for-owner-module-11.md',
  },
  {
    workflowName: 'staff_approval_expiry_alert',
    label: 'Alert before a staff approval or certificate ends',
    entityType: 'Employee',
    duration: { value: 60, unit: 'calendarDays' },
    escalationStages: [],
    citation:
      'Owner decision 239: sixty days before, not a legal period, an office default editable by the office. See docs/questions-for-owner-module-11.md',
  },
  {
    workflowName: 'renewal_idle',
    label: 'A renewal nobody moved',
    entityType: 'RenewalCase',
    duration: { value: 30, unit: 'businessDays' },
    escalationStages: [],
    citation:
      'Module 18 item 2: thirty working days, not a legal period, an office default editable by the office. It was a literal in the retention sweep. See docs/questions-for-owner-module-18.md',
  },
  {
    workflowName: 'lead_erasure_offer',
    label: 'A lead who never became a customer',
    entityType: 'Lead',
    duration: { value: 12, unit: 'months' },
    escalationStages: [],
    citation:
      'Owner decision 242/1: a year after the last contact, not a legal period («لا نص قانونياً عندنا يحدد المدة»), an office default editable by the office.',
  },
  {
    workflowName: 'cabinet_inspection',
    label: 'The round of the locked cabinets',
    entityType: 'PrivacyRound',
    duration: { value: 1, unit: 'months' },
    escalationStages: [],
    citation:
      'PRIV-SOP-02, step 8: an internal standard of the office, not a legal period, editable by the office.',
  },
  {
    workflowName: 'electronic_records_review',
    label: 'The review of electronic records',
    entityType: 'PrivacyRound',
    duration: { value: 3, unit: 'months' },
    escalationStages: [],
    citation:
      'PRIV-SOP-07, step 1: an internal standard of the office, not a legal period, editable by the office.',
  },
  {
    workflowName: 'paper_records_review',
    label: 'The review of the paper archive',
    entityType: 'PrivacyRound',
    duration: { value: 12, unit: 'months' },
    escalationStages: [],
    citation:
      'PRIV-SOP-07, step 1: an internal standard of the office, not a legal period, editable by the office.',
  },
  {
    workflowName: 'retention_schedule_review',
    label: 'The review of the retention table',
    entityType: 'PrivacyRound',
    duration: { value: 12, unit: 'months' },
    escalationStages: [],
    citation:
      'PRIV-STD-03, 11.1: an internal standard of the office, not a legal period, editable by the office.',
  },
  {
    workflowName: 'privacy_notice_review',
    label: 'The review of the privacy notices',
    entityType: 'PrivacyRound',
    duration: { value: 12, unit: 'months' },
    escalationStages: [],
    citation:
      'PRIV-STD-01, indicator 2: an internal standard of the office, not a legal period, editable by the office.',
  },
  {
    workflowName: 'data_inventory_review',
    label: 'The review of the data inventory',
    entityType: 'PrivacyRound',
    duration: { value: 12, unit: 'months' },
    escalationStages: [],
    citation:
      'PRIV-STD-02, 6.6: an internal standard of the office, not a legal period, editable by the office.',
  },
  {
    workflowName: 'processing_register_review',
    label: 'The review of the processing register',
    entityType: 'PrivacyRound',
    duration: { value: 12, unit: 'months' },
    escalationStages: [],
    citation:
      'PRIV-SOP-02, step 9: an internal standard of the office, not a legal period, editable by the office.',
  },
  {
    workflowName: 'standards_review',
    label: 'The review of the standards and procedures',
    entityType: 'PrivacyRound',
    duration: { value: 12, unit: 'months' },
    escalationStages: [],
    citation:
      'PRIV-STD-01, 11: an internal standard of the office, not a legal period, editable by the office.',
  },
  {
    workflowName: 'application_form_sample',
    label: 'The sample of application forms',
    entityType: 'PrivacySample',
    duration: { value: 7, unit: 'calendarDays' },
    escalationStages: [],
    citation:
      'PRIV-SOP-01, step 8: an internal standard of the office, not a legal period, editable by the office.',
  },
  {
    workflowName: 'data_share_sample',
    label: 'The sample of data shares',
    entityType: 'PrivacySample',
    duration: { value: 3, unit: 'months' },
    escalationStages: [],
    citation:
      'PRIV-SOP-06, step 8: an internal standard of the office, not a legal period, editable by the office.',
  },
  {
    workflowName: 'temporary_permission_longest',
    label: 'The longest temporary permission',
    entityType: 'TemporaryPermission',
    duration: { value: 90, unit: 'calendarDays' },
    escalationStages: [],
    citation:
      'PRIV-SOP-03, exception 1: an internal standard of the office, not a legal period, editable by the office.',
  },
  {
    workflowName: 'privacy_status_report',
    label: 'The privacy status report',
    entityType: 'PrivacyStatusReport',
    duration: { value: 6, unit: 'months' },
    escalationStages: [],
    citation:
      'PRIV-STD-01, 6.7: an internal standard of the office, not a legal period, editable by the office.',
  },
];

const SLA_REGISTRY_BY_NAME = new Map(
  SLA_REGISTRY.map((entry) => [entry.workflowName, entry]),
);

export function getSlaRegistryEntry(workflowName: string): SlaRegistryEntry {
  const entry = SLA_REGISTRY_BY_NAME.get(workflowName);
  if (!entry) {
    throw new Error(
      `Unknown SLA workflow "${workflowName}" — not present in SLA_REGISTRY (sla-registry.config.ts)`,
    );
  }
  return entry;
}

/**
 * Non-throwing sibling of {@link getSlaRegistryEntry} — returns `undefined`
 * for an unknown `workflowName` instead of throwing. Used by the Process 43
 * SLA dashboard, which reads persisted `SlaTimer.workflowName` values that
 * could name a workflow since renamed or removed from the registry: a
 * monitoring view must degrade gracefully (fall back to the raw name), not
 * crash on a legacy row.
 */
export function findSlaRegistryEntry(
  workflowName: string,
): SlaRegistryEntry | undefined {
  return SLA_REGISTRY_BY_NAME.get(workflowName);
}
