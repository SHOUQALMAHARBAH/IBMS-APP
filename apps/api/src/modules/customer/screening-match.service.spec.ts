import { describe, expect, it, vi } from 'vitest';
import {
  ConflictException,
  NotFoundException,
  UnprocessableEntityException,
} from '@nestjs/common';
import { ScreeningMatchService } from './screening-match.service';
import type { ScreeningMatchRepository } from '../../repositories/screening-match.repository';
import type { AuditService } from '../audit/audit.service';
import type { KycRecordRepository } from '../../repositories/kyc-record.repository';
import type { WatchlistEntryRepository } from '../../repositories/watchlist-entry.repository';
import type { SlaTimerService } from '../sla/sla-timer.service';
import type { DutySegregationService } from '../duty-segregation/duty-segregation.service';
import type { AuthenticatedUser } from '../auth/auth.types';

const actor = { id: 'compliance-1' } as AuthenticatedUser;

function matchRow(over: Record<string, unknown> = {}) {
  return {
    id: 'sm-1',
    kycRecordId: 'kyc-1',
    watchlistEntryId: 'wl-1',
    subjectName: 'Ahmad Khalid Al Hashimi',
    subjectCanonical: 'ahmad al hashimi khaled',
    entrySource: 'OFAC_SDN',
    entrySourceRecordId: '2674',
    entryFullName: 'AHMAD AL HASHIMI',
    entryListProgram: 'SDGT',
    matchType: 'fuzzy',
    status: 'pending',
    // Part B §16 — a decision may only be recorded on a case somebody picked
    // up, so the fixture for the decision path is a case UNDER REVIEW. The
    // refusal from OPEN is covered on its own, at the e2e level, against the
    // real transition table.
    caseStatus: 'UNDER_REVIEW',
    detectedAt: new Date('2026-09-09T00:00:00.000Z'),
    reviewedByUserId: null,
    reviewedAt: null,
    reviewReason: null,
    // OWNER DECISION 167/6 — the seventeenth pair's three columns and its escape column. The
    // DEFAULT fixture carries no proposal, because that is the state every real match is in when
    // it reaches the queue: a batch raised it and no human has proposed anything.
    clearanceProposedByUserId: null,
    clearanceProposedAt: null,
    clearanceProposalReason: null,
    combinedDutyActId: null,
    combinedDutyAct: null,
    watchlistEntry: {
      id: 'wl-1',
      source: 'OFAC_SDN',
      sourceRecordId: '2674',
      fullName: 'AHMAD AL HASHIMI',
      listProgram: 'SDGT',
      remarks: null,
    },
    kycRecord: {
      id: 'kyc-1',
      customerId: 'cust-1',
      status: 'APPROVED',
      isEdd: true,
      customer: { id: 'cust-1', legalName: 'Acme Ltd', status: 'ACTIVE' },
    },
    ...over,
  };
}

function makeDeps(over: Record<string, unknown> = {}) {
  const matches = {
    findMany: vi.fn().mockResolvedValue([matchRow()]),
    findById: vi.fn().mockResolvedValue(matchRow()),
    countPending: vi.fn().mockResolvedValue(3),
    recordDecision: vi.fn().mockResolvedValue({ id: 'sm-1' }),
    recordClearanceProposal: vi.fn().mockResolvedValue({ id: 'sm-1' }),
    withdrawClearanceProposal: vi.fn().mockResolvedValue({ id: 'sm-1' }),
    ...(over.matches as object),
  };
  const audit = { record: vi.fn().mockResolvedValue(undefined) };
  const kycRecords = { update: vi.fn().mockResolvedValue({}) };
  const sla = { resolve: vi.fn().mockResolvedValue({ count: 1 }) };
  const watchlistEntries = {
    hasUsableEntries: vi.fn().mockResolvedValue(true),
  };
  /*
   * OWNER DECISION 167/6 — the duty-segregation engine, doubled.
   *
   * `resolve` returning NULL is the SEGREGATED two-person path: the engine's own contract is that
   * null means "no escape act is needed, write it". Overriding it to return an id is how the
   * COMBINED path is exercised, and overriding it to THROW is how the segregated self-clearance
   * refusal is — which is the real engine's behaviour, asserted in its own spec.
   */
  const dutySegregation = {
    resolve: vi.fn().mockResolvedValue(null),
    ...(over.dutySegregation as object),
  };
  const service = new ScreeningMatchService(
    matches as unknown as ScreeningMatchRepository,
    watchlistEntries as unknown as WatchlistEntryRepository,
    kycRecords as unknown as KycRecordRepository,
    sla as unknown as SlaTimerService,
    audit as unknown as AuditService,
    dutySegregation as unknown as DutySegregationService,
  );
  return {
    service,
    matches,
    audit,
    kycRecords,
    sla,
    watchlistEntries,
    dutySegregation,
  };
}

/**
 * OWNER DECISION 167/6 — a match whose false-positive clearance has been PROPOSED by somebody
 * else, which is the only state a clearance can now be recorded from.
 *
 * ⚠️ EVERY CLEARING TEST BELOW USES THIS, AND THAT CHANGE IS THE RULE LANDING. Before her ruling
 * they ran on the default fixture — no proposal, one actor — and each of them would now be refused
 * `SANCTIONS_CLEARANCE_NEEDS_PROPOSAL`. Their old form is recorded in the comment on the first one;
 * what they assert about the reason, the audit row and the SLA timer is unchanged, because the
 * ruling added a precondition and changed nothing about the clearance itself.
 */
const OTHER_OFFICER = 'compliance-2';

function makeDepsWithProposal(over: Record<string, unknown> = {}) {
  return makeDeps({
    ...over,
    matches: {
      findById: vi.fn().mockResolvedValue(
        matchRow({
          clearanceProposedByUserId: OTHER_OFFICER,
          clearanceProposedAt: new Date('2026-11-30T00:00:00.000Z'),
          clearanceProposalReason: 'Different nationality on the passport.',
        }),
      ),
      ...(over.matches as object),
    },
  });
}

describe('ScreeningMatchService.list', () => {
  it('projects the customer, the matched subject and the list entry together', async () => {
    const deps = makeDeps();
    const [row] = await deps.service.list({ status: 'pending' }, actor);
    expect(row.customerLegalName).toBe('Acme Ltd');
    expect(row.subjectName).toBe('Ahmad Khalid Al Hashimi');
    expect(row.listEntryName).toBe('AHMAD AL HASHIMI');
    expect(row.listSource).toBe('OFAC_SDN (SDGT)');
    expect(row.matchType).toBe('fuzzy');
  });

  it('audits the read as sensitive data access when rows came back', async () => {
    const deps = makeDeps();
    await deps.service.list({ status: 'pending' }, actor);
    expect(deps.audit.record).toHaveBeenCalledWith(
      expect.objectContaining({
        action: 'READ',
        entityType: 'ScreeningMatch',
        isSensitiveDataAccess: true,
      }),
    );
  });

  it('never puts a customer or subject name into the audit row', async () => {
    const deps = makeDeps();
    await deps.service.list({ status: 'pending' }, actor);
    const serialised = JSON.stringify(deps.audit.record.mock.calls);
    expect(serialised).not.toContain('Acme Ltd');
    expect(serialised).not.toContain('Al Hashimi');
  });

  it('is not a sensitive access when the queue is empty', async () => {
    const deps = makeDeps({
      matches: { findMany: vi.fn().mockResolvedValue([]) },
    });
    await deps.service.list({ status: 'pending' }, actor);
    expect(deps.audit.record).toHaveBeenCalledWith(
      expect.objectContaining({ isSensitiveDataAccess: false }),
    );
  });
});

describe('ScreeningMatchService.decide', () => {
  it('clears a false positive — a SECOND person recording what the first proposed', async () => {
    // ⚠️ THIS TEST USED TO READ `const deps = makeDeps()` and clear in one actor's single press.
    // OWNER DECISION 167/6 made that a refusal, so the fixture now carries another officer's
    // proposal. The three assertions below are UNCHANGED: the reason still has to survive intact
    // on the row, which is where a reviewer and a regulator read it.
    const deps = makeDepsWithProposal();
    const reason =
      'Different date of birth and nationality; not the sanctioned individual.';
    await deps.service.decide('sm-1', 'cleared', reason, actor);
    // The justification IS the control — it must survive intact, on the row
    // itself, which is where a reviewer and a regulator read it.
    expect(deps.matches.recordDecision).toHaveBeenCalledWith(
      expect.objectContaining({
        status: 'cleared',
        reviewedByUserId: 'compliance-1',
        reviewReason: reason,
      }),
    );
  });

  it('does NOT copy the free-text reason into the audit row', async () => {
    // This is the one free-text field on a sanctions path, so it is exactly
    // where a reviewer writes "our client is not the <name> on the SDN list".
    // The audit row records that a reason exists and points at the entity —
    // sensitive-data-handling.md, log identifiers not the sensitive value.
    const deps = makeDepsWithProposal();
    await deps.service.decide(
      'sm-1',
      'cleared',
      'Not the same person as Ahmad Al-Hashimi of Amman; DOB differs.',
      actor,
    );
    const serialised = JSON.stringify(deps.audit.record.mock.calls);
    expect(serialised).not.toContain('Ahmad Al-Hashimi');
    expect(serialised).not.toContain('DOB differs');
    // ...but the audit row still records THAT a reason was given, so the
    // decision is not indistinguishable from one made with no basis.
    expect(serialised).toContain('reviewReasonRecorded');
  });

  it('records a confirm as an APPROVE and a clear as a REJECT', async () => {
    const confirmed = makeDeps();
    await confirmed.service.decide(
      'sm-1',
      'confirmed',
      'Same individual — DOB and passport match.',
      actor,
    );
    expect(confirmed.audit.record).toHaveBeenCalledWith(
      expect.objectContaining({ action: 'APPROVE' }),
    );

    const cleared = makeDepsWithProposal();
    await cleared.service.decide(
      'sm-1',
      'cleared',
      'Common name coincidence only.',
      actor,
    );
    expect(cleared.audit.record).toHaveBeenCalledWith(
      expect.objectContaining({ action: 'REJECT' }),
    );
  });

  it('409s a match that was already reviewed — a recorded decision is not overwritten', async () => {
    const deps = makeDeps({
      matches: {
        findById: vi.fn().mockResolvedValue(
          matchRow({
            status: 'cleared',
            reviewedAt: new Date('2026-09-08T00:00:00.000Z'),
          }),
        ),
      },
    });
    await expect(
      deps.service.decide(
        'sm-1',
        'confirmed',
        'Changing my mind about this.',
        actor,
      ),
    ).rejects.toBeInstanceOf(ConflictException);
    expect(deps.matches.recordDecision).not.toHaveBeenCalled();
  });

  it('409s when another reviewer decided it concurrently (0-row conditional write)', async () => {
    const deps = makeDepsWithProposal({
      matches: { recordDecision: vi.fn().mockResolvedValue(null) },
    });
    await expect(
      deps.service.decide(
        'sm-1',
        'cleared',
        'False positive, verified.',
        actor,
      ),
    ).rejects.toBeInstanceOf(ConflictException);
  });

  it('404s an unknown match', async () => {
    const deps = makeDeps({
      matches: { findById: vi.fn().mockResolvedValue(null) },
    });
    await expect(
      deps.service.decide(
        'nope',
        'cleared',
        'False positive, verified.',
        actor,
      ),
    ).rejects.toBeInstanceOf(NotFoundException);
  });
});

/**
 * OWNER DECISION 167/6 — «مطابقة خاطئة» في العقوبات تتبع إعداد الفصل بين المهام: مفصول ⟵ شخص
 * ثانٍ؛ مدموج ⟵ الشخص نفسه بسبب.
 *
 * Both settings are tested, and the refusal test asserts WHICH refusal — a bare `rejects.toThrow()`
 * here would pass on the 404, the 409 and the case-status 422 as happily as on the one this
 * decision is about.
 */
describe('owner decision 167/6 — clearing a match follows the duty-segregation setting', () => {
  it('SEPARATED: a second person records what the first proposed, and NO act is written', async () => {
    const deps = makeDepsWithProposal();
    await deps.service.decide('sm-1', 'cleared', 'A stated basis.', actor);
    // The engine is asked, and it answers null the moment the two ids differ — with no database
    // read at all, which is why a SEGREGATED office pays nothing for this mode existing.
    expect(deps.dutySegregation.resolve).toHaveBeenCalledWith(
      expect.objectContaining({
        constraint: 'ScreeningMatch_maker_checker_distinct',
        makerId: OTHER_OFFICER,
        checkerId: 'compliance-1',
        entityId: 'sm-1',
      }),
    );
    expect(deps.matches.recordDecision).toHaveBeenCalledWith(
      expect.objectContaining({ status: 'cleared', combinedDutyActId: null }),
    );
  });

  it('COMBINED: the same person does both halves and the ACT ID reaches the write', async () => {
    const deps = makeDeps({
      matches: {
        findById: vi.fn().mockResolvedValue(
          matchRow({
            // The proposer IS the actor — the only case that reaches the mode read.
            clearanceProposedByUserId: 'compliance-1',
            clearanceProposedAt: new Date('2026-11-30T00:00:00.000Z'),
            clearanceProposalReason: 'Different nationality on the passport.',
          }),
        ),
      },
      dutySegregation: { resolve: vi.fn().mockResolvedValue('act-9') },
    });
    await deps.service.decide(
      'sm-1',
      'cleared',
      'One compliance officer in this office; basis as proposed.',
      actor,
    );
    // ⛔ The escape column is what the CHECK constraint requires. A service that asked the engine
    // and discarded its answer would be refused by the database — which is the direction this
    // asserts, because the opposite (asserting the write succeeded) is satisfied by a mock.
    expect(deps.matches.recordDecision).toHaveBeenCalledWith(
      expect.objectContaining({ combinedDutyActId: 'act-9' }),
    );
  });

  it('SEPARATED: a self-clearance is REFUSED by the engine, and the write is never attempted', async () => {
    const deps = makeDeps({
      matches: {
        findById: vi.fn().mockResolvedValue(
          matchRow({
            clearanceProposedByUserId: 'compliance-1',
            clearanceProposedAt: new Date('2026-11-30T00:00:00.000Z'),
            clearanceProposalReason: 'Different nationality on the passport.',
          }),
        ),
      },
      dutySegregation: {
        // The real engine's refusal is `assertDifferentActors`, which names the checker permission
        // and where to see who holds it. Doubled here because the engine has its own spec; what
        // THIS asserts is that the service does not write when the engine refuses.
        resolve: vi
          .fn()
          .mockRejectedValue(
            new UnprocessableEntityException(
              'ScreeningMatch.clear: the person who records this cannot be the person who proposed it.',
            ),
          ),
      },
    });
    await expect(
      deps.service.decide('sm-1', 'cleared', 'A stated basis.', actor),
    ).rejects.toBeInstanceOf(UnprocessableEntityException);
    expect(deps.matches.recordDecision).not.toHaveBeenCalled();
  });

  it('a clearance with NO proposal is refused, and the refusal is NAMED', async () => {
    const deps = makeDeps();
    await expect(
      deps.service.decide('sm-1', 'cleared', 'A stated basis.', actor),
    ).rejects.toMatchObject({
      // ⚠️ The CODE, not the prose. A screen that recognised this by its English would silently
      // stop recognising it the day the sentence is reworded — `/settings/email`'s own defect.
      response: { code: 'SANCTIONS_CLEARANCE_NEEDS_PROPOSAL' },
    });
    expect(deps.matches.recordDecision).not.toHaveBeenCalled();
    // ⛔ And the engine is never even asked: there is no maker to compare.
    expect(deps.dutySegregation.resolve).not.toHaveBeenCalled();
  });

  it('⛔ CONFIRMING needs no proposal and no second person — her ruling names the clearance alone', async () => {
    // The direction that proves the rule is not over-applied. A confirmed match keeps the customer
    // escalated and hands the file to Compliance; requiring two people for it would leave an office
    // with one compliance officer unable to record a REAL hit.
    const deps = makeDeps();
    await deps.service.decide(
      'sm-1',
      'confirmed',
      'Same individual — DOB and passport match.',
      actor,
    );
    expect(deps.matches.recordDecision).toHaveBeenCalledWith(
      expect.objectContaining({ status: 'confirmed', combinedDutyActId: null }),
    );
    expect(deps.dutySegregation.resolve).not.toHaveBeenCalled();
  });
});

describe('owner decision 167/6 — proposing and withdrawing', () => {
  it('records the proposer, the date and the basis', async () => {
    const deps = makeDeps();
    await deps.service.proposeClearance(
      'sm-1',
      'Different nationality on the passport.',
      actor,
    );
    expect(deps.matches.recordClearanceProposal).toHaveBeenCalledWith(
      expect.objectContaining({
        id: 'sm-1',
        clearanceProposedByUserId: 'compliance-1',
        clearanceProposalReason: 'Different nationality on the passport.',
      }),
    );
  });

  it('does NOT copy the proposal basis into the audit row', async () => {
    // Same reasoning as the clearance reason one screen down: this is where a reviewer writes
    // that our client is not the person on the SDN list, so it is a PII capture point by
    // construction.
    const deps = makeDeps();
    await deps.service.proposeClearance(
      'sm-1',
      'Not the Ahmad Al-Hashimi of Amman; passport issued elsewhere.',
      actor,
    );
    const serialised = JSON.stringify(deps.audit.record.mock.calls);
    expect(serialised).not.toContain('Ahmad Al-Hashimi');
    expect(serialised).not.toContain('passport issued elsewhere');
    expect(serialised).toContain('clearanceProposalReasonRecorded');
  });

  it('409s a second proposal, naming the refusal', async () => {
    const deps = makeDepsWithProposal();
    await expect(
      deps.service.proposeClearance('sm-1', 'A different basis.', actor),
    ).rejects.toMatchObject({
      response: { code: 'SANCTIONS_CLEARANCE_PROPOSAL_EXISTS' },
    });
    expect(deps.matches.recordClearanceProposal).not.toHaveBeenCalled();
  });

  it('refuses a proposal on a case nobody picked up — the same precondition a decision has', async () => {
    const deps = makeDeps({
      matches: {
        findById: vi.fn().mockResolvedValue(matchRow({ caseStatus: 'OPEN' })),
      },
    });
    await expect(
      deps.service.proposeClearance('sm-1', 'A stated basis.', actor),
    ).rejects.toBeInstanceOf(UnprocessableEntityException);
    expect(deps.matches.recordClearanceProposal).not.toHaveBeenCalled();
  });

  it('⛔ only the PROPOSER may withdraw, and the refusal is named', async () => {
    // Without this a second person could take somebody else's proposal away and replace it with
    // their own — the self-clearance this pair exists to stop, performed in two steps.
    const deps = makeDepsWithProposal();
    await expect(
      deps.service.withdrawClearanceProposal('sm-1', actor),
    ).rejects.toMatchObject({
      response: { code: 'SANCTIONS_CLEARANCE_NOT_YOUR_PROPOSAL' },
    });
    expect(deps.matches.withdrawClearanceProposal).not.toHaveBeenCalled();
  });

  it('the proposer CAN withdraw their own, which is why a typo does not strand the match', async () => {
    const deps = makeDeps({
      matches: {
        findById: vi.fn().mockResolvedValue(
          matchRow({
            clearanceProposedByUserId: 'compliance-1',
            clearanceProposedAt: new Date('2026-11-30T00:00:00.000Z'),
            clearanceProposalReason: 'Typed the wrong basis entirely.',
          }),
        ),
      },
    });
    await deps.service.withdrawClearanceProposal('sm-1', actor);
    expect(deps.matches.withdrawClearanceProposal).toHaveBeenCalledWith({
      id: 'sm-1',
      proposedByUserId: 'compliance-1',
    });
  });
});

describe('ScreeningMatchService — a decision has consequences', () => {
  it('resolves the review SLA timer on EITHER outcome', async () => {
    for (const decision of ['cleared', 'confirmed'] as const) {
      // The proposed fixture serves BOTH outcomes: a confirmation ignores the proposal entirely
      // (her ruling names «مطابقة خاطئة» alone), so running both through one fixture also asserts
      // that the confirmation path is indifferent to it.
      const deps = makeDepsWithProposal();
      await deps.service.decide('sm-1', decision, 'A stated basis.', actor);
      expect(deps.sla.resolve).toHaveBeenCalledWith(
        expect.objectContaining({
          entityType: 'ScreeningMatch',
          entityId: 'sm-1',
          workflowName: 'sanctions_match_review',
        }),
      );
    }
  });

  it('forces the KYC file back into review when a match is CONFIRMED', async () => {
    // "Never auto-block" is deliberate and stands. But before this, confirming
    // a TRUE sanctions hit left KYCRecord, Customer, isEdd and RiskRating
    // byte-identical to clearing it — adjudicating a real match changed
    // nothing observable. Expiring nextReviewDueAt puts it back in front of
    // Compliance via the re-KYC sweep that already exists.
    const deps = makeDeps();
    await deps.service.decide(
      'sm-1',
      'confirmed',
      'Same individual; DOB and passport match.',
      actor,
    );
    const [kycId, patch] = deps.kycRecords.update.mock.calls[0] as [
      string,
      { nextReviewDueAt: Date },
    ];
    expect(kycId).toBe('kyc-1');
    expect(patch.nextReviewDueAt).toBeInstanceOf(Date);
  });

  it('does NOT touch the KYC file when a match is cleared as a false positive', async () => {
    const deps = makeDepsWithProposal();
    await deps.service.decide(
      'sm-1',
      'cleared',
      'Common name coincidence; different nationality.',
      actor,
    );
    expect(deps.kycRecords.update).not.toHaveBeenCalled();
  });

  it('never lets a failed side effect undo a committed decision', async () => {
    const deps = makeDeps();
    deps.sla.resolve.mockRejectedValue(new Error('sla down'));
    deps.kycRecords.update.mockRejectedValue(new Error('db down'));
    await expect(
      deps.service.decide('sm-1', 'confirmed', 'A stated basis.', actor),
    ).resolves.toBeDefined();
    expect(deps.matches.recordDecision).toHaveBeenCalled();
  });
});
