import type { SlaSourceType } from '@ibms/db';

/**
 * WHERE EACH SLA ACTUALLY COMES FROM — the provenance half of every registry
 * entry, stated per workflow rather than inferred.
 *
 * ## Why this is a hand-written table and not a parser
 *
 * `SlaRegistryEntry.citation` is free text. The obvious shortcut — "REGULATORY
 * if the citation mentions PRIV-STD or PRIV-SOP" — produces a WRONG answer on
 * this very data set: `vendor_termination_access_revocation`'s citation reads
 * "no independent PRIV-SOP figure identified beyond the backlog", and a
 * substring match reads that NEGATION as a citation and stamps the SLA
 * regulatory. Claiming legal force for a figure whose own note says nobody
 * found a legal source for it is precisely the failure this whole feature
 * exists to prevent, so the classification is explicit and reviewable.
 *
 * ## The rule applied
 *
 * `REGULATORY` only where the citation names a specific governing document
 * section as the source of THE FIGURE — a `PRIV-STD-*` section, a `PRIV-SOP-*`
 * procedure, or the Governing Policy. Everything else is classified by what it
 * actually is. Where there was doubt the entry is deliberately classified
 * DOWN, never up: under-claiming legal force is recoverable, over-claiming it
 * is the thing a regulator would take issue with.
 *
 * The durations, escalation stages and entity types still come from
 * `SLA_REGISTRY` — this table adds only provenance, so there remains exactly
 * one place a duration is written.
 */
export interface SlaPolicySource {
  sourceType: SlaSourceType;
  /** The specific rule/row relied on. Mandatory for REGULATORY (DB CHECK). */
  sourceReference: string | null;
  /** The governing document. Mandatory for REGULATORY (DB CHECK). */
  sourceDocument: string | null;
  sourceSection: string | null;
  /** Why this classification, in the reviewer's own terms. Seeded into
   * `SlaPolicy.description` so the reasoning travels with the row. */
  rationale: string;
}

const PDPL_REGISTRY = 'ibms-brain/meta/lex/pdpl-sla-timers.md';

export const SLA_POLICY_SOURCES: Readonly<Record<string, SlaPolicySource>> = {
  // --- REGULATORY: the figure is traceable to a governing document section --
  consent_withdrawal: {
    sourceType: 'REGULATORY',
    sourceReference: 'Consent withdrawal (M03)',
    sourceDocument: 'PRIV-STD-01',
    sourceSection: '§6.3 (also PRIV-SOP-04)',
    rationale: `PDPL consent-withdrawal deadline; figure carried by ${PDPL_REGISTRY} and sourced to PRIV-STD-01 §6.3.`,
  },
  dsr_access_deletion: {
    sourceType: 'REGULATORY',
    sourceReference: 'DSR — Access / Deletion (M04)',
    sourceDocument: 'PRIV-STD-01',
    sourceSection: '§6.4 (also PRIV-SOP-05)',
    rationale:
      'Statutory data-subject-request turnaround. PRIV-STD-01 §6.4 is the source of the figure.',
  },
  dsr_correction_objection: {
    sourceType: 'REGULATORY',
    sourceReference: 'DSR — Correction / Objection (M04)',
    sourceDocument: 'PRIV-STD-01',
    sourceSection: '§6.4 (also PRIV-SOP-05)',
    rationale:
      'Statutory data-subject-request turnaround. PRIV-STD-01 §6.4 is the source of the figure.',
  },
  termination_access_revocation: {
    sourceType: 'REGULATORY',
    sourceReference: 'Termination access revocation (M05)',
    sourceDocument: 'PRIV-STD-02',
    sourceSection: 'PRIV-SOP-01/02/03',
    rationale:
      'Access-control obligation on termination; figure sourced to PRIV-STD-02.',
  },
  quarterly_access_review: {
    sourceType: 'REGULATORY',
    sourceReference: 'Quarterly access review (M05)',
    sourceDocument: 'PRIV-STD-02',
    sourceSection: 'PRIV-SOP-01/02/03',
    rationale:
      'Periodic access-recertification cadence; figure sourced to PRIV-STD-02.',
  },
  disposal_batch_execution: {
    sourceType: 'REGULATORY',
    sourceReference: 'Disposal batch execution (M06)',
    sourceDocument: 'PRIV-STD-03',
    sourceSection: 'PRIV-SOP-07/08',
    rationale:
      'Retention/disposal execution deadline; figure sourced to PRIV-STD-03.',
  },
  legal_hold_necessity_review: {
    sourceType: 'REGULATORY',
    sourceReference: 'Legal Hold necessity review (M06)',
    sourceDocument: 'PRIV-STD-03',
    sourceSection: 'PRIV-SOP-07/08',
    rationale: 'Legal-hold review cadence; figure sourced to PRIV-STD-03.',
  },
  vendor_annual_review: {
    sourceType: 'REGULATORY',
    sourceReference: 'Vendor annual review (M07)',
    sourceDocument: 'PRIV-STD-04',
    sourceSection: 'PRIV-SOP-10',
    rationale:
      'Third-party/processor review cadence; figure sourced to PRIV-STD-04.',
  },
  data_sharing_decision: {
    sourceType: 'REGULATORY',
    sourceReference: 'Data sharing decision (M08)',
    sourceDocument: 'PRIV-STD-04',
    sourceSection: '§6.1/§6.5 (also PRIV-SOP-06)',
    rationale:
      'Data-sharing decision turnaround; figure sourced to PRIV-STD-04 §6.1/§6.5. Carries a shorter regulatory-channel variant.',
  },
  incident_containment: {
    sourceType: 'REGULATORY',
    sourceReference: 'Incident containment (M09)',
    sourceDocument: 'Governing Policy',
    sourceSection: '§12 (also PRIV-SOP-09)',
    rationale:
      'Breach-containment clock; figure sourced to the Governing Policy §12.',
  },
  incident_senior_management_notification: {
    sourceType: 'REGULATORY',
    sourceReference: 'Material incident — Senior Management notification (M09)',
    sourceDocument: 'Governing Policy',
    sourceSection: '§12 (also PRIV-SOP-09)',
    rationale:
      'Material-incident notification clock; figure sourced to the Governing Policy §12.',
  },
  dpia_review: {
    sourceType: 'REGULATORY',
    sourceReference: 'DPIA screening review (M10)',
    sourceDocument: 'PRIV-STD-01',
    sourceSection: '§6.6',
    rationale: 'DPIA review turnaround; figure sourced to PRIV-STD-01 §6.6.',
  },

  // --- OPERATIONAL: real, tracked, but no governing-document figure ---------
  vendor_termination_access_revocation: {
    sourceType: 'OPERATIONAL',
    sourceReference: 'Vendor access revocation on termination (M07)',
    sourceDocument: PDPL_REGISTRY,
    sourceSection: 'backlog Part C #71',
    rationale:
      'Deliberately NOT classified REGULATORY. The M07 obligation to revoke vendor access is real, but this entry\'s own citation states that "no independent PRIV-SOP figure [was] identified beyond the backlog" — so the DURATION has no governing-document source, and only the duration is what an SLA asserts. Classified down rather than up.',
  },
  renewal_workflow_start: {
    sourceType: 'OPERATIONAL',
    sourceReference: 'Renewal workflow start',
    sourceDocument: 'IBMS_Full_Scope_Context_Document.docx',
    sourceSection: 'Part 3.9',
    rationale:
      'A brokerage operating-model target from the business context document, not privacy regulation. Tracked in the same registry for convenience; that does not make it law.',
  },
  claim_followup_insurer_response: {
    sourceType: 'OPERATIONAL',
    sourceReference: 'Claim follow-up (insurer non-response)',
    sourceDocument: 'IBMS_Full_Scope_Context_Document.docx',
    sourceSection: 'Part 3.5 (Claims)',
    rationale:
      'A claims-handling operating target from the business context document. No regulator sets this figure.',
  },

  // --- INTERNAL_POLICY: drafted figures with no authority behind them -------
  // Every one of these carries "DRAFT, UNSOURCED" in its own citation. This is
  // the honest home for them, and the reason this table exists at all.
  kyc_standard_review: {
    sourceType: 'INTERNAL_POLICY',
    sourceReference: null,
    sourceDocument: null,
    sourceSection: null,
    rationale:
      "DRAFT, UNSOURCED. No PRIV-SOP/PRIV-STD or pdpl-sla-timers.md row covers KYC compliance-review turnaround — see ibms-brain/meta/lex/kyc-aml-sla-timers.md. A CBJ AML/CFT instruction or the broker's own AML policy should supply the real figure.",
  },
  kyc_edd_review: {
    sourceType: 'INTERNAL_POLICY',
    sourceReference: null,
    sourceDocument: null,
    sourceSection: null,
    rationale:
      'DRAFT, UNSOURCED. No governing document covers EDD review turnaround — see ibms-brain/meta/lex/kyc-aml-sla-timers.md.',
  },
  sanctions_match_review: {
    sourceType: 'INTERNAL_POLICY',
    sourceReference: null,
    sourceDocument: null,
    sourceSection: null,
    rationale:
      "DRAFT, UNSOURCED. Nothing covers turnaround for adjudicating a sanctions-list match. Drafted tighter than the standard KYC review because an unadjudicated match on a live customer is a live exposure — that reasoning is the broker's, not a regulator's.",
  },
  service_request_fulfilment: {
    sourceType: 'INTERNAL_POLICY',
    sourceReference: null,
    sourceDocument: null,
    sourceSection: null,
    rationale:
      'DRAFT, UNSOURCED. A published service-standard / contractual courtesy target, not a statutory SLA.',
  },
  /*
   * OWNER DECISION 211 ANSWER 5. INTERNAL_POLICY and not CONTRACTUAL: this is the office's GENERAL
   * figure, the one that applies when no agreement says otherwise — a company's own agreed
   * figure is contractual and lives on its agreement record. ⛔ And never REGULATORY: «ولا يُسمّى
   * قانونياً» is her sentence, and no instrument states a period for an insurer's quotation.
   *
   * ⚠️ The rationale is the SAME sentence migration `20270120130000` writes for every existing
   * office, so an office seeded and an office migrated read alike.
   */
  rfq_quote_response: {
    sourceType: 'INTERNAL_POLICY',
    sourceReference: null,
    sourceDocument: null,
    sourceSection: null,
    rationale:
      "The office's general figure for how long an insurer takes to answer a request for quotes, after which a follow-up alert is raised. An office default (owner decision 211 answer 5): not a legal period, and editable by the office. A company with its own agreed figure carries it on its agreement record.",
  },
  /** Module 4 item 6 — how long the link sent to a customer works. The office's own figure. */
  mandate_link_expiry: {
    sourceType: 'INTERNAL_POLICY',
    sourceReference: null,
    sourceDocument: null,
    sourceSection: null,
    rationale:
      'How long the link that asks a customer to confirm a mandate works. An office default (owner decision 218 answer 1): not a legal period, and editable by the office.',
  },
  /** Owner decision 251 — how long a statement's link opens again. The office's own figure. */
  statement_link_reopening: {
    sourceType: 'INTERNAL_POLICY',
    sourceReference: null,
    sourceDocument: null,
    sourceSection: null,
    rationale:
      'How long the link of a statement of account opens again after the customer first opened it. An office default (owner decision 251): not a legal period, and editable by the office.',
  },
  /** Module 7, left from module 4 — when a mandate is about to end. The office's own figure. */
  mandate_ending_soon: {
    sourceType: 'INTERNAL_POLICY',
    sourceReference: null,
    sourceDocument: null,
    sourceSection: null,
    rationale:
      'How long before its end a mandate is listed as about to end. An office default (owner decision 236): not a legal period, and editable by the office.',
  },
  erasure_cancellation_window: {
    sourceType: 'INTERNAL_POLICY',
    sourceReference: null,
    sourceDocument: null,
    sourceSection: null,
    rationale:
      "How many days pass between the approval of a customer's erasure and its running, so that whoever approved it or the office manager may cancel. An office default (owner decision 240), never fewer than seven.",
  },
  unattached_paper: {
    sourceType: 'INTERNAL_POLICY',
    sourceReference: null,
    sourceDocument: null,
    sourceSection: null,
    rationale:
      'After how many days a co-brokerage paper that was attached to no agreement is deleted. An office default (owner decision 233/2), never fewer than seven.',
  },
  unsaved_paper: {
    sourceType: 'INTERNAL_POLICY',
    sourceReference: null,
    sourceDocument: null,
    sourceSection: null,
    rationale:
      'After how many days a paper that was uploaded for a form and never saved with it is deleted. An office default (owner decision 241/5), never fewer than seven.',
  },
  cheque_due_alert: {
    sourceType: 'INTERNAL_POLICY',
    sourceReference: null,
    sourceDocument: null,
    sourceSection: null,
    rationale:
      'How many days before the date written on a cheque the finance page starts to say it. An office default (module 8 item 6), at least one.',
  },
  deletion_notice_lead: {
    sourceType: 'INTERNAL_POLICY',
    sourceReference: null,
    sourceDocument: null,
    sourceSection: null,
    rationale:
      'How many days before a deletion its notice is written. An office default (owner decision 233/2), never fewer than two.',
  },
  replaced_medical_report: {
    sourceType: 'INTERNAL_POLICY',
    sourceReference: null,
    sourceDocument: null,
    sourceSection: null,
    rationale:
      'After how many days a medical report that was replaced is deleted. An office default (owner decision 234), never fewer than seven.',
  },
  refused_import_row: {
    sourceType: 'INTERNAL_POLICY',
    sourceReference: null,
    sourceDocument: null,
    sourceSection: null,
    rationale:
      'After how many days a refused import row that nobody corrected is deleted. An office default (owner decision 234), never fewer than thirty.',
  },
  staff_approval_expiry_alert: {
    sourceType: 'INTERNAL_POLICY',
    sourceReference: null,
    sourceDocument: null,
    sourceSection: null,
    rationale:
      'How many days before an approval or a certificate ends the office is told. An office default (owner decision 239): not a legal period, and editable by the office.',
  },
  renewal_idle: {
    sourceType: 'INTERNAL_POLICY',
    sourceReference: null,
    sourceDocument: null,
    sourceSection: null,
    rationale:
      'After how many working days an open renewal that nobody moved goes to customer retention. An office default (module 18): not a legal period, and editable by the office.',
  },
  lead_erasure_offer: {
    sourceType: 'INTERNAL_POLICY',
    sourceReference: null,
    sourceDocument: null,
    sourceSection: null,
    rationale:
      'How long after the last contact with a lead who never became a customer his data is offered for erasure. An office default (owner decision 242): not a legal period, and editable by the office.',
  },
  cabinet_inspection: {
    sourceType: 'INTERNAL_POLICY',
    sourceReference: null,
    sourceDocument: null,
    sourceSection: null,
    rationale:
      'How long after the last round of the cabinets where papers are kept the next one is due. An internal standard of the office (PRIV-SOP-02, step 8): not a legal period, and editable by the office.',
  },
  electronic_records_review: {
    sourceType: 'INTERNAL_POLICY',
    sourceReference: null,
    sourceDocument: null,
    sourceSection: null,
    rationale:
      'How long after the last review of the electronic records by their department the next one is due. An internal standard of the office (PRIV-SOP-07, step 1): not a legal period, and editable by the office.',
  },
  paper_records_review: {
    sourceType: 'INTERNAL_POLICY',
    sourceReference: null,
    sourceDocument: null,
    sourceSection: null,
    rationale:
      'How long after the last review of the paper archive by its department the next one is due. An internal standard of the office (PRIV-SOP-07, step 1): not a legal period, and editable by the office.',
  },
  retention_schedule_review: {
    sourceType: 'INTERNAL_POLICY',
    sourceReference: null,
    sourceDocument: null,
    sourceSection: null,
    rationale:
      'How long after the last review of the retention table the next one is due. An internal standard of the office (PRIV-STD-03, 11.1): not a legal period, and editable by the office.',
  },
  privacy_notice_review: {
    sourceType: 'INTERNAL_POLICY',
    sourceReference: null,
    sourceDocument: null,
    sourceSection: null,
    rationale:
      'How long after the last review of the privacy notices the next one is due. An internal standard of the office (PRIV-STD-01, indicator 2): not a legal period, and editable by the office.',
  },
  data_inventory_review: {
    sourceType: 'INTERNAL_POLICY',
    sourceReference: null,
    sourceDocument: null,
    sourceSection: null,
    rationale:
      'How long after the last review of the data inventory the next one is due. An internal standard of the office (PRIV-STD-02, 6.6): not a legal period, and editable by the office.',
  },
  processing_register_review: {
    sourceType: 'INTERNAL_POLICY',
    sourceReference: null,
    sourceDocument: null,
    sourceSection: null,
    rationale:
      'How long after the last review of the register of processing the next one is due. An internal standard of the office (PRIV-SOP-02, step 9): not a legal period, and editable by the office.',
  },
  standards_review: {
    sourceType: 'INTERNAL_POLICY',
    sourceReference: null,
    sourceDocument: null,
    sourceSection: null,
    rationale:
      'How long after the last review of the standards and procedures the next one is due. An internal standard of the office (PRIV-STD-01, 11): not a legal period, and editable by the office.',
  },
  application_form_sample: {
    sourceType: 'INTERNAL_POLICY',
    sourceReference: null,
    sourceDocument: null,
    sourceSection: null,
    rationale:
      'How often the system picks application forms at random for a person to check. An internal standard of the office (PRIV-SOP-01, step 8): not a legal period, and editable by the office.',
  },
  data_share_sample: {
    sourceType: 'INTERNAL_POLICY',
    sourceReference: null,
    sourceDocument: null,
    sourceSection: null,
    rationale:
      'How often the system picks shares of data at random for a person to check. An internal standard of the office (PRIV-SOP-06, step 8): not a legal period, and editable by the office.',
  },
  temporary_permission_longest: {
    sourceType: 'INTERNAL_POLICY',
    sourceReference: null,
    sourceDocument: null,
    sourceSection: null,
    rationale:
      'The longest a temporary permission may last. The system refuses more than ninety days whatever is written here. An internal standard of the office (PRIV-SOP-03, exception 1): not a legal period, and editable by the office.',
  },
  privacy_status_report: {
    sourceType: 'INTERNAL_POLICY',
    sourceReference: null,
    sourceDocument: null,
    sourceSection: null,
    rationale:
      'How long after the last privacy status report the next one is due. An internal standard of the office (PRIV-STD-01, 6.7): not a legal period, and editable by the office.',
  },
  complaint_resolution: {
    sourceType: 'INTERNAL_POLICY',
    sourceReference: null,
    sourceDocument: null,
    sourceSection: null,
    rationale:
      "DRAFT, UNSOURCED. CBJ conduct-of-business territory; a CBJ complaint-handling instruction should supply the real figure. Until one is cited this is the broker's own target.",
  },
};

/** `SLA-` + the workflow name upper-cased, e.g. `SLA-DSR-ACCESS-DELETION`. A
 * stable identifier governance documents can quote, which must not change when
 * the duration does. */
export function slaPolicyCodeFor(workflowName: string): string {
  return `SLA-${workflowName.toUpperCase().replace(/_/g, '-')}`;
}
