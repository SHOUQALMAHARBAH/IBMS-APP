import { describe, expect, it } from 'vitest';
import {
  findSlaRegistryEntry,
  getSlaRegistryEntry,
  SLA_REGISTRY,
} from './sla-registry.config';

// The 15 SLA types named in ibms-brain/meta/lex/pdpl-sla-timers.md's
// registry table — a completeness check so a future accidental removal (or
// typo'd rename) of a row is caught here rather than silently shrinking the
// registry below what backlog A.8 requires ("wired to every SLA type").
const EXPECTED_PDPL_WORKFLOW_NAMES = [
  'consent_withdrawal',
  'dsr_access_deletion',
  'dsr_correction_objection',
  'termination_access_revocation',
  'quarterly_access_review',
  'disposal_batch_execution',
  'legal_hold_necessity_review',
  'vendor_annual_review',
  'vendor_termination_access_revocation',
  'data_sharing_decision',
  'incident_containment',
  'incident_senior_management_notification',
  'dpia_review',
  'renewal_workflow_start',
  'claim_followup_insurer_response',
].sort();

// Backlog Part C #3-4's two KYC/EDD review workflows — deliberately NOT part
// of the PDPL-sourced 14 above (see the DRAFT/UNSOURCED citation on each in
// sla-registry.config.ts); kept as a separate list so the PDPL-completeness
// check above stays a precise match to pdpl-sla-timers.md, not a moving
// target every time a non-PDPL SLA is added to this same generic engine.
const EXPECTED_NON_PDPL_WORKFLOW_NAMES = [
  'kyc_standard_review',
  'kyc_edd_review',
  'service_request_fulfilment',
  'complaint_resolution',
  // Backlog Part C #49 — adjudicating a queued sanctions match. DRAFT and
  // UNSOURCED like the two KYC rows: nothing in pdpl-sla-timers.md or
  // kyc-aml-sla-timers.md names a turnaround for this.
  'sanctions_match_review',
  // Module 5, owner decision 211 answer 5 — the office's general figure for an insurer's answer
  // to a request for quotes. The office's own, editable, and never called legal.
  'rfq_quote_response',
  // Module 4 — how long the link sent to a customer works. The office's own, editable.
  'mandate_link_expiry',
  // Owner decision 251 — how long a statement's link opens again after its first opening.
  'statement_link_reopening',
  // Module 7 (left from module 4) — how long before its end a mandate is listed as about to end.
  'mandate_ending_soon',
  // Module 11 — the waits before a deletion, and the staff alert. The office's own.
  'erasure_cancellation_window',
  'unattached_paper',
  // Module 8 — a paper uploaded for a form and never saved with it (owner decision 241/5).
  'unsaved_paper',
  'cheque_due_alert',
  'deletion_notice_lead',
  'replaced_medical_report',
  'refused_import_row',
  'staff_approval_expiry_alert',
  'renewal_idle',
  'lead_erasure_offer',
  // CLOSING STAGE 1 — the rounds, the two samples, the longest temporary permission and the report
  // twice a year: the office's own standards (PRIV-SOP-*, PRIV-STD-*), never a legal period.
  'cabinet_inspection',
  'electronic_records_review',
  'paper_records_review',
  'retention_schedule_review',
  'privacy_notice_review',
  'data_inventory_review',
  'processing_register_review',
  'standards_review',
  'application_form_sample',
  'data_share_sample',
  'temporary_permission_longest',
  'privacy_status_report',
].sort();

describe('SLA_REGISTRY', () => {
  it('has exactly the 15 PDPL-sourced workflow types named in pdpl-sla-timers.md, plus the drafted non-PDPL ones', () => {
    expect([...SLA_REGISTRY.map((e) => e.workflowName)].sort()).toEqual(
      [
        ...EXPECTED_PDPL_WORKFLOW_NAMES,
        ...EXPECTED_NON_PDPL_WORKFLOW_NAMES,
      ].sort(),
    );
  });

  it('has no duplicate workflowName', () => {
    const names = SLA_REGISTRY.map((e) => e.workflowName);
    expect(new Set(names).size).toBe(names.length);
  });

  it('gives every entry a non-empty citation and at least one escalation stage', () => {
    /*
     * MODULE 5, OWNER DECISION 211 ANSWER 5 — ONE ENTRY HAS NO STAGE, DECLARED BY NAME.
     * `rfq_quote_response` is a FIGURE the durations table holds, not a timer anything opens: the
     * RFQ copies its number at creation and the existing follow-up sweep does the reminding. A
     * stage here would name somebody to escalate to on a clock that never runs. Checked in BOTH
     * directions, so a second stage-less entry fails and so does this one gaining a stage nobody
     * decided.
     */
    const READ_AS_A_FIGURE_NEVER_TIMED = [
      'rfq_quote_response',
      'mandate_link_expiry',
      'statement_link_reopening',
      'mandate_ending_soon',
      'erasure_cancellation_window',
      'unattached_paper',
      'unsaved_paper',
      'cheque_due_alert',
      'deletion_notice_lead',
      'replaced_medical_report',
      'refused_import_row',
      'staff_approval_expiry_alert',
      'renewal_idle',
      'lead_erasure_offer',
      'cabinet_inspection',
      'electronic_records_review',
      'paper_records_review',
      'retention_schedule_review',
      'privacy_notice_review',
      'data_inventory_review',
      'processing_register_review',
      'standards_review',
      'application_form_sample',
      'data_share_sample',
      'temporary_permission_longest',
      'privacy_status_report',
    ];
    for (const entry of SLA_REGISTRY) {
      expect(entry.citation.length).toBeGreaterThan(0);
    }
    expect(
      SLA_REGISTRY.filter((e) => e.escalationStages.length === 0).map(
        (e) => e.workflowName,
      ),
    ).toEqual(READ_AS_A_FIGURE_NEVER_TIMED);
  });

  it('gives the two DSR workflows a T-3-business-day DPO stage before a General Manager stage at the due date', () => {
    for (const workflowName of [
      'dsr_access_deletion',
      'dsr_correction_objection',
    ]) {
      const entry = getSlaRegistryEntry(workflowName);
      expect(entry.escalationStages).toEqual([
        {
          offset: { value: -3, unit: 'businessDays' },
          escalateTo: 'DATA_PROTECTION_OFFICER',
        },
        {
          offset: { value: 0, unit: 'businessDays' },
          escalateTo: 'GENERAL_MANAGER',
        },
      ]);
    }
  });

  it('EDD review carries a longer duration than the standard KYC review (backlog Part C #3-4 "a separate, longer SLA")', () => {
    const standard = getSlaRegistryEntry('kyc_standard_review');
    const edd = getSlaRegistryEntry('kyc_edd_review');
    expect(standard.duration.unit).toBe('businessDays');
    expect(edd.duration.unit).toBe('businessDays');
    expect(edd.duration.value).toBeGreaterThan(standard.duration.value);
  });

  it('marks every non-PDPL entry as drafted/unsourced, unlike the 14 PDPL rows', () => {
    /*
     * `rfq_quote_response` is neither: it is not a statutory period AND it is not a draft nobody
     * sourced — the owner DECIDED it (decision 211 answer 5: nine working days, the office's own).
     * So it cites her decision, and calling it «DRAFT, UNSOURCED» would be a false statement
     * about a figure that has an author. Asserted on its own line, both ways.
     */
    const OWNER_DECIDED: Record<string, RegExp> = {
      rfq_quote_response: /Owner decision 211 answer 5/,
      mandate_link_expiry: /Owner decision 218 answer 1/,
      statement_link_reopening: /Owner decision 251/,
      mandate_ending_soon: /Owner decision 236/,
      erasure_cancellation_window: /Owner decision 240/,
      unattached_paper: /Owner decision 233\/2/,
      unsaved_paper: /Owner decision 241\/5/,
      cheque_due_alert: /Module 8 item 6/,
      deletion_notice_lead: /Owner decision 233\/2/,
      replaced_medical_report: /Owner decision 234/,
      refused_import_row: /Owner decision 234/,
      staff_approval_expiry_alert: /Owner decision 239/,
      renewal_idle: /Module 18 item 2/,
      lead_erasure_offer: /Owner decision 242/,
    };
    // CLOSING STAGE 1 — sourced from the office's own standards and procedures, and named there.
    const OFFICE_STANDARD = EXPECTED_NON_PDPL_WORKFLOW_NAMES.filter((name) =>
      /^PRIV-(SOP|STD)-\d\d/.test(getSlaRegistryEntry(name).citation),
    );
    expect(OFFICE_STANDARD).toHaveLength(12);
    for (const name of OFFICE_STANDARD)
      OWNER_DECIDED[name] = /an internal standard of the office/;
    for (const workflowName of EXPECTED_NON_PDPL_WORKFLOW_NAMES) {
      if (OWNER_DECIDED[workflowName]) {
        const { citation } = getSlaRegistryEntry(workflowName);
        expect(citation).toMatch(OWNER_DECIDED[workflowName]);
        expect(citation).toMatch(/not a legal period/);
        expect(citation).not.toMatch(/DRAFT, UNSOURCED/);
        continue;
      }
      expect(getSlaRegistryEntry(workflowName).citation).toMatch(
        /DRAFT, UNSOURCED/,
      );
    }
    for (const workflowName of EXPECTED_PDPL_WORKFLOW_NAMES) {
      expect(getSlaRegistryEntry(workflowName).citation).not.toMatch(
        /DRAFT, UNSOURCED/,
      );
    }
  });

  it('only data_sharing_decision defines a regulatory-channel override duration', () => {
    for (const entry of SLA_REGISTRY) {
      if (entry.workflowName === 'data_sharing_decision') {
        expect(entry.regulatoryChannelDuration).toEqual({
          value: 1,
          unit: 'businessDays',
        });
      } else {
        expect(entry.regulatoryChannelDuration).toBeUndefined();
      }
    }
  });
});

describe('getSlaRegistryEntry', () => {
  it('throws on an unknown workflow name', () => {
    expect(() => getSlaRegistryEntry('not_a_real_workflow')).toThrow(
      /Unknown SLA workflow/,
    );
  });

  it('returns the matching entry for a known workflow name', () => {
    expect(getSlaRegistryEntry('consent_withdrawal').entityType).toBe(
      'ConsentRecord',
    );
  });
});

describe('findSlaRegistryEntry', () => {
  it('returns undefined for an unknown workflow name instead of throwing', () => {
    expect(findSlaRegistryEntry('not_a_real_workflow')).toBeUndefined();
  });

  it('returns the matching entry for a known workflow name', () => {
    expect(findSlaRegistryEntry('complaint_resolution')?.entityType).toBe(
      'Complaint',
    );
  });
});
